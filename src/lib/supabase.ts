import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { PatternArchetype, Puzzle, ReviewRecord } from '../types';

const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(envUrl && envKey && !envUrl.includes('YOUR_PROJECT_ID'));

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(envUrl!, envKey!)
  : null;

const LOCAL_REVIEWS_KEY = 'patterndojo_reviews_v1';
const LOCAL_AI_CACHE_KEY = 'patterndojo_ai_cache_v1';

export async function loadInitialDataset(): Promise<{
  patterns: PatternArchetype[];
  puzzles: Puzzle[];
  reviews: Record<string, ReviewRecord>;
  source: 'supabase' | 'local';
}> {
  if (supabase) {
    try {
      const [{ data: patData, error: patErr }, { data: revData }] = await Promise.all([
        supabase.from('patterns').select('*').order('elo_leak_score', { ascending: false }),
        supabase.from('review_states').select('*'),
      ]);

      if (!patErr && patData && patData.length > 0) {
        // Paginate puzzles cleanly beyond Supabase's 1000-row cap
        const pageRanges: [number, number][] = [
          [0, 999],
          [1000, 1999],
          [2000, 3499],
        ];
        const pages = await Promise.all(
          pageRanges.map(([from, to]) =>
            supabase
              .from('puzzles')
              .select('*')
              .order('fixable_priority', { ascending: false })
              .range(from, to)
          )
        );
        const allPuzzles = pages.flatMap((p) => (p.data as Puzzle[]) || []);
        if (allPuzzles.length > 0) {
          const revMap: Record<string, ReviewRecord> = {};
          for (const r of (revData as ReviewRecord[]) || []) {
            revMap[r.puzzle_id] = r;
          }
          // Merge any offline local reviews not yet synced
          const localRevs = loadLocalReviews();
          const merged = { ...localRevs, ...revMap };
          return {
            patterns: patData as PatternArchetype[],
            puzzles: allPuzzles,
            reviews: merged,
            source: 'supabase',
          };
        }
      }
    } catch (err) {
      console.warn('[supabase] Falling back to bundled static dataset:', err);
    }
  }

  // Zero-lag static CDN load (works immediately on Render Static Sites)
  const [patRes, puzRes] = await Promise.all([
    fetch('/data/patterns_clean.json'),
    fetch('/data/puzzles_clean.json'),
  ]);
  const patterns = (await patRes.json()) as PatternArchetype[];
  const puzzles = (await puzRes.json()) as Puzzle[];
  const reviews = loadLocalReviews();
  return { patterns, puzzles, reviews, source: 'local' };
}

export function loadLocalReviews(): Record<string, ReviewRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_REVIEWS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ReviewRecord>) : {};
  } catch {
    return {};
  }
}

export async function saveReviewRecord(record: ReviewRecord): Promise<void> {
  // Always persist locally first for 0ms lag
  try {
    const cur = loadLocalReviews();
    cur[record.puzzle_id] = record;
    localStorage.setItem(LOCAL_REVIEWS_KEY, JSON.stringify(cur));
  } catch {
    // ignore quota errors
  }

  if (supabase) {
    const { error } = await supabase.from('review_states').upsert(
      { ...record, updated_at: new Date().toISOString() },
      { onConflict: 'puzzle_id' }
    );
    if (error) console.warn('[supabase] review upsert error:', error.message);
  }
}

export function clearLocalReviews(): void {
  localStorage.removeItem(LOCAL_REVIEWS_KEY);
}

export async function getCachedExplanation(cacheKey: string): Promise<string | null> {
  try {
    const localMap = JSON.parse(localStorage.getItem(LOCAL_AI_CACHE_KEY) || '{}') as Record<string, string>;
    if (localMap[cacheKey]) return localMap[cacheKey];
  } catch {
    // ignore
  }

  if (supabase) {
    const { data } = await supabase
      .from('ai_explanations')
      .select('explanation')
      .eq('cache_key', cacheKey)
      .maybeSingle();
    if (data?.explanation) {
      saveLocalExplanation(cacheKey, data.explanation);
      return data.explanation;
    }
  }
  return null;
}

function saveLocalExplanation(cacheKey: string, explanation: string) {
  try {
    const localMap = JSON.parse(localStorage.getItem(LOCAL_AI_CACHE_KEY) || '{}') as Record<string, string>;
    localMap[cacheKey] = explanation;
    localStorage.setItem(LOCAL_AI_CACHE_KEY, JSON.stringify(localMap));
  } catch {
    // ignore
  }
}

export async function saveCachedExplanation(
  cacheKey: string,
  fen: string,
  movePlayedUci: string,
  explanation: string,
  model: string
): Promise<void> {
  saveLocalExplanation(cacheKey, explanation);
  if (supabase) {
    await supabase.from('ai_explanations').upsert(
      { cache_key: cacheKey, fen, move_played_uci: movePlayedUci, explanation, model },
      { onConflict: 'cache_key' }
    );
  }
}
