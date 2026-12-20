import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { PatternArchetype, Puzzle, ReviewRecord } from '../types';

const LOCAL_REVIEWS_KEY = 'patterndojo_reviews_v1';
const LOCAL_SOLVED_KEY = 'ghodabkl_solved_puzzles_v1';
const LOCAL_AI_CACHE_KEY = 'patterndojo_ai_cache_v1';
const CLOUD_CONFIG_KEY = 'ghodabkl_cloud_config_v1';

export interface CloudSyncConfig {
  url: string;
  anonKey: string;
  profileId: string;
}

export interface SyncStatusResult {
  reviews: Record<string, ReviewRecord>;
  solvedIds: string[];
  source: 'supabase' | 'local';
  lastSyncedAt: string | null;
  error: string | null;
}

const envUrl = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) || '').trim();
const envKey = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '').trim();

function isValidSupabaseUrl(url: string): boolean {
  return Boolean(url && url.startsWith('https://') && !url.includes('YOUR_PROJECT_ID'));
}

export const isEnvSupabaseConfigured = Boolean(isValidSupabaseUrl(envUrl) && envKey.length > 20);

export function loadCloudConfig(): CloudSyncConfig {
  let saved: Partial<CloudSyncConfig> = {};
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (raw) saved = JSON.parse(raw) as Partial<CloudSyncConfig>;
  } catch {
    // ignore
  }
  const url = (saved.url || '').trim() || (isEnvSupabaseConfigured ? envUrl : '');
  const anonKey = (saved.anonKey || '').trim() || (isEnvSupabaseConfigured ? envKey : '');
  const profileId = (saved.profileId || 'main').trim() || 'main';
  return { url, anonKey, profileId };
}

let cachedClient: SupabaseClient | null = null;
let cachedClientKey = '';

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = loadCloudConfig();
  if (!isValidSupabaseUrl(cfg.url) || !cfg.anonKey) {
    cachedClient = null;
    cachedClientKey = '';
    return null;
  }
  const key = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedClientKey === key) return cachedClient;
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedClientKey = key;
  return cachedClient;
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseClient() !== null;
}

export function saveCloudConfig(cfg: CloudSyncConfig): void {
  const clean: CloudSyncConfig = {
    url: cfg.url.trim(),
    anonKey: cfg.anonKey.trim(),
    profileId: cfg.profileId.trim() || 'main',
  };
  try {
    localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
  cachedClient = null;
  cachedClientKey = '';
}

export function loadLocalReviews(): Record<string, ReviewRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_REVIEWS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ReviewRecord>) : {};
  } catch {
    return {};
  }
}

export function saveLocalReviewsMap(map: Record<string, ReviewRecord>): void {
  try {
    localStorage.setItem(LOCAL_REVIEWS_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function loadLocalSolvedIds(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_SOLVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveLocalSolvedIds(ids: string[]): void {
  try {
    localStorage.setItem(LOCAL_SOLVED_KEY, JSON.stringify(ids));
  } catch {
    // ignore quota errors
  }
}

function reviewTimestamp(r: ReviewRecord): number {
  if (!r.last_review) return 0;
  const t = new Date(r.last_review).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function isReviewNewer(candidate: ReviewRecord, existing: ReviewRecord | undefined): boolean {
  if (!existing) return true;
  const tc = reviewTimestamp(candidate);
  const te = reviewTimestamp(existing);
  if (tc !== te) return tc > te;
  return (candidate.reps || 0) > (existing.reps || 0);
}

async function fetchAllRows<T>(
  client: SupabaseClient,
  table: string,
  profileId: string
): Promise<{ rows: T[]; error: string | null }> {
  const PAGE = 1000;
  const all: T[] = [];
  for (let from = 0; from < 10000; from += PAGE) {
    const { data, error } = await client
      .from(table)
      .select('*')
      .eq('profile_id', profileId)
      .range(from, from + PAGE - 1);
    if (error) return { rows: [], error: error.message };
    const batch = (data as T[]) || [];
    all.push(...batch);
    if (batch.length < PAGE) break;
  }
  return { rows: all, error: null };
}

/**
 * Two-way sync between browser localStorage and Supabase Cloud Postgres:
 * - Pulls all cloud FSRS reviews & solved heatmap IDs for the active profile
 * - Merges with local progress (newest review wins; solved IDs unioned)
 * - Auto-pushes any unsynced local progress up to Supabase so existing progress migrates seamlessly
 */
export async function syncProgressWithCloud(): Promise<SyncStatusResult> {
  const localReviews = loadLocalReviews();
  const localSolved = loadLocalSolvedIds();
  const client = getSupabaseClient();

  if (!client) {
    const unionSet = new Set<string>([...localSolved, ...Object.keys(localReviews)]);
    return {
      reviews: localReviews,
      solvedIds: Array.from(unionSet),
      source: 'local',
      lastSyncedAt: null,
      error: null,
    };
  }

  const { profileId } = loadCloudConfig();

  try {
    const [revRes, solvedRes] = await Promise.all([
      fetchAllRows<ReviewRecord & { profile_id?: string }>(client, 'user_reviews', profileId),
      fetchAllRows<{ puzzle_id: string }>(client, 'user_solved', profileId),
    ]);

    if (revRes.error) throw new Error(`user_reviews: ${revRes.error}`);
    if (solvedRes.error) throw new Error(`user_solved: ${solvedRes.error}`);

    const cloudReviewsMap: Record<string, ReviewRecord> = {};
    for (const row of revRes.rows) {
      cloudReviewsMap[row.puzzle_id] = {
        puzzle_id: row.puzzle_id,
        cluster_id: row.cluster_id,
        due: row.due,
        stability: row.stability,
        difficulty: row.difficulty,
        elapsed_days: row.elapsed_days,
        scheduled_days: row.scheduled_days,
        learning_steps: row.learning_steps ?? 0,
        reps: row.reps,
        lapses: row.lapses,
        state: row.state,
        last_review: row.last_review,
        last_solve_ms: row.last_solve_ms,
      };
    }

    const cloudSolvedSet = new Set<string>(solvedRes.rows.map((r) => r.puzzle_id));

    // Merge reviews (newest wins) and collect local-newer records to push up
    const mergedReviews: Record<string, ReviewRecord> = { ...cloudReviewsMap };
    const reviewsToPush: Array<ReviewRecord & { profile_id: string; updated_at: string }> = [];
    const nowIso = new Date().toISOString();

    for (const [pid, localRec] of Object.entries(localReviews)) {
      const cloudRec = cloudReviewsMap[pid];
      if (isReviewNewer(localRec, cloudRec)) {
        mergedReviews[pid] = localRec;
        reviewsToPush.push({ ...localRec, profile_id: profileId, updated_at: nowIso });
      }
    }

    // Union solved IDs and collect local-only solved IDs to push up
    const mergedSolvedSet = new Set<string>([
      ...cloudSolvedSet,
      ...localSolved,
      ...Object.keys(mergedReviews),
    ]);
    const solvedToPush: Array<{ profile_id: string; puzzle_id: string; solved_at: string }> = [];
    for (const pid of mergedSolvedSet) {
      if (!cloudSolvedSet.has(pid)) {
        solvedToPush.push({ profile_id: profileId, puzzle_id: pid, solved_at: nowIso });
      }
    }

    // Batch upsert any local-only/newer rows up to Supabase
    const BATCH = 200;
    for (let i = 0; i < reviewsToPush.length; i += BATCH) {
      const { error } = await client
        .from('user_reviews')
        .upsert(reviewsToPush.slice(i, i + BATCH), { onConflict: 'profile_id,puzzle_id' });
      if (error) throw new Error(`Push reviews: ${error.message}`);
    }
    for (let i = 0; i < solvedToPush.length; i += BATCH) {
      const { error } = await client
        .from('user_solved')
        .upsert(solvedToPush.slice(i, i + BATCH), { onConflict: 'profile_id,puzzle_id' });
      if (error) throw new Error(`Push solved: ${error.message}`);
    }

    const mergedSolvedArr = Array.from(mergedSolvedSet);
    saveLocalReviewsMap(mergedReviews);
    saveLocalSolvedIds(mergedSolvedArr);

    return {
      reviews: mergedReviews,
      solvedIds: mergedSolvedArr,
      source: 'supabase',
      lastSyncedAt: nowIso,
      error: null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Cloud sync failed';
    console.warn('[supabase] Sync error:', msg);
    const unionSet = new Set<string>([...localSolved, ...Object.keys(localReviews)]);
    return {
      reviews: localReviews,
      solvedIds: Array.from(unionSet),
      source: 'local',
      lastSyncedAt: null,
      error: msg,
    };
  }
}

export async function loadInitialDataset(): Promise<{
  patterns: PatternArchetype[];
  puzzles: Puzzle[];
  reviews: Record<string, ReviewRecord>;
  solvedIds: string[];
  source: 'supabase' | 'local';
  lastSyncedAt: string | null;
  syncError: string | null;
}> {
  // Always load static puzzle/pattern JSON from fast CDN in parallel with cloud progress sync
  const [patRes, puzRes, syncRes] = await Promise.all([
    fetch('/data/patterns_clean.json'),
    fetch('/data/puzzles_clean.json'),
    syncProgressWithCloud(),
  ]);

  const patterns = (await patRes.json()) as PatternArchetype[];
  const puzzles = (await puzRes.json()) as Puzzle[];

  return {
    patterns,
    puzzles,
    reviews: syncRes.reviews,
    solvedIds: syncRes.solvedIds,
    source: syncRes.source,
    lastSyncedAt: syncRes.lastSyncedAt,
    syncError: syncRes.error,
  };
}

export async function saveReviewRecord(record: ReviewRecord): Promise<boolean> {
  try {
    const cur = loadLocalReviews();
    cur[record.puzzle_id] = record;
    saveLocalReviewsMap(cur);
  } catch {
    // ignore
  }

  const client = getSupabaseClient();
  if (!client) return false;
  const { profileId } = loadCloudConfig();
  const nowIso = new Date().toISOString();

  const [revRes, solRes] = await Promise.all([
    client
      .from('user_reviews')
      .upsert({ ...record, profile_id: profileId, updated_at: nowIso }, { onConflict: 'profile_id,puzzle_id' }),
    client
      .from('user_solved')
      .upsert({ profile_id: profileId, puzzle_id: record.puzzle_id, solved_at: nowIso }, { onConflict: 'profile_id,puzzle_id' }),
  ]);

  if (revRes.error) {
    console.warn('[supabase] review upsert error:', revRes.error.message);
    return false;
  }
  if (solRes.error) {
    console.warn('[supabase] solved upsert error:', solRes.error.message);
  }
  return true;
}

export async function saveSolvedPuzzleId(puzzleId: string): Promise<boolean> {
  const cur = loadLocalSolvedIds();
  if (!cur.includes(puzzleId)) {
    saveLocalSolvedIds([...cur, puzzleId]);
  }

  const client = getSupabaseClient();
  if (!client) return false;
  const { profileId } = loadCloudConfig();

  const { error } = await client
    .from('user_solved')
    .upsert(
      { profile_id: profileId, puzzle_id: puzzleId, solved_at: new Date().toISOString() },
      { onConflict: 'profile_id,puzzle_id' }
    );
  if (error) {
    console.warn('[supabase] solved upsert error:', error.message);
    return false;
  }
  return true;
}

export async function clearAllProgress(): Promise<void> {
  localStorage.removeItem(LOCAL_REVIEWS_KEY);
  localStorage.removeItem(LOCAL_SOLVED_KEY);

  const client = getSupabaseClient();
  if (!client) return;
  const { profileId } = loadCloudConfig();

  await Promise.all([
    client.from('user_reviews').delete().eq('profile_id', profileId),
    client.from('user_solved').delete().eq('profile_id', profileId),
  ]);
}

export function clearLocalReviews(): void {
  localStorage.removeItem(LOCAL_REVIEWS_KEY);
  localStorage.removeItem(LOCAL_SOLVED_KEY);
}

export async function getCachedExplanation(cacheKey: string): Promise<string | null> {
  try {
    const localMap = JSON.parse(localStorage.getItem(LOCAL_AI_CACHE_KEY) || '{}') as Record<string, string>;
    if (localMap[cacheKey]) return localMap[cacheKey];
  } catch {
    // ignore
  }

  const client = getSupabaseClient();
  if (client) {
    const { data } = await client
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
  const client = getSupabaseClient();
  if (client) {
    await client.from('ai_explanations').upsert(
      { cache_key: cacheKey, fen, move_played_uci: movePlayedUci, explanation, model },
      { onConflict: 'cache_key' }
    );
  }
}
