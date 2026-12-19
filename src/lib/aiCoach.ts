import type { AIConfig, PatternArchetype, Puzzle } from '../types';
import { getCachedExplanation, saveCachedExplanation } from './supabase';

const AI_CONFIG_KEY = 'patterndojo_ai_config_v1';

export function loadAIConfig(): AIConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY);
    if (raw) return JSON.parse(raw) as AIConfig;
  } catch {
    // ignore
  }
  const envKey = (import.meta.env.VITE_AI_API_KEY as string | undefined) || '';
  const envProvider = (import.meta.env.VITE_AI_PROVIDER as AIConfig['provider'] | undefined) || 'groq';
  return {
    provider: envKey ? envProvider : 'groq',
    apiKey: envKey,
    model: envProvider === 'gemini' ? 'gemini-2.5-flash' : 'llama-3.3-70b-versatile',
  };
}

export function saveAIConfig(cfg: AIConfig): void {
  localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(cfg));
}

export function buildDeterministicBreakdown(puzzle: Puzzle, pattern?: PatternArchetype): string {
  const tagsClean =
    puzzle.tags.length > 0
      ? puzzle.tags.slice(0, 3).map((t) => t.replace(/_/g, ' ')).join(', ')
      : 'tactical oversight';

  const squaresClean =
    puzzle.spotlight_squares.length > 0
      ? `Key squares: **${puzzle.spotlight_squares.join(', ')}**. `
      : '';

  const refPart = puzzle.refutation_san
    ? `Opponent refutes it with **${puzzle.refutation_san}**.`
    : 'This hands over the decisive advantage immediately.';

  const rule = pattern?.mental_checklist
    ? pattern.mental_checklist
    : 'Run a 2-second blunder check (checks, captures, undefended pieces) before committing.';

  return [
    `• **Why ${puzzle.move_played_san} fails:** Drops **-${puzzle.wdl_drop}%** win probability (${tagsClean}). ${refPart}`,
    `• **Why ${puzzle.best_move_san} works:** ${squaresClean}Playing **${puzzle.best_move_san}** as ${puzzle.my_color} neutralizes the threat and keeps control.`,
    `• **Coach's Rule:** ${rule}`,
  ].join('\n');
}

export async function fetchGroundedCoachExplanation(
  puzzle: Puzzle,
  pattern: PatternArchetype | undefined,
  cfg: AIConfig,
  opts?: { forceRefresh?: boolean }
): Promise<{ text: string; cached: boolean; source: string; note?: string }> {
  const cacheKey = `${puzzle.fen}|${puzzle.move_played_uci}`;

  if (!opts?.forceRefresh) {
    try {
      const cached = await getCachedExplanation(cacheKey);
      if (cached) {
        return { text: cached, cached: true, source: 'cache' };
      }
    } catch {
      // non-fatal cache read failure
    }
  }

  if (!cfg.apiKey || cfg.provider === 'none') {
    return {
      text: buildDeterministicBreakdown(puzzle, pattern),
      cached: false,
      source: 'deterministic',
    };
  }

  const dossier = {
    side_to_move: puzzle.my_color,
    phase: puzzle.phase,
    archetype: pattern?.title || 'Tactical Blunder',
    move_played: puzzle.move_played_san,
    best_move: puzzle.best_move_san,
    wdl_drop_pct: puzzle.wdl_drop,
    opponent_refutation: puzzle.refutation_san,
    verified_tags: puzzle.tags,
    spotlight_squares: puzzle.spotlight_squares,
    mental_checklist: pattern?.mental_checklist || '',
  };

  const systemPrompt =
    'You are a sharp, concise Grandmaster chess coach helping a player eliminate recurring visual blunder patterns. ' +
    'ONLY use the verified chess facts in the JSON dossier—NEVER invent board squares, pieces, or moves not stated in the dossier. ' +
    'Reply in 3 tight bullets starting with "• " (max 85 words total): ' +
    '1) Why the played move fails (cite the refutation). ' +
    '2) What visual cue screams the best move. ' +
    '3) A 1-sentence anti-blunder trigger to remember next game.';

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 15000);

  try {
    let text = '';
    if (cfg.provider === 'groq') {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model || 'llama-3.3-70b-versatile',
          temperature: 0.25,
          max_tokens: 240,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: JSON.stringify(dossier) },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Groq HTTP ${res.status}`);
      const data = await res.json();
      text = data.choices?.[0]?.message?.content?.trim() || '';
    } else if (cfg.provider === 'gemini') {
      const model = cfg.model || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: JSON.stringify(dossier) }] }],
          generationConfig: { temperature: 0.25, maxOutputTokens: 240 },
        }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
    }

    if (text) {
      try {
        await saveCachedExplanation(cacheKey, puzzle.fen, puzzle.move_played_uci, text, cfg.model);
      } catch {
        // non-fatal cache write failure
      }
      return { text, cached: false, source: cfg.provider };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'API error';
    console.warn('[aiCoach] API call failed, falling back to verified engine breakdown:', msg);
    return {
      text: buildDeterministicBreakdown(puzzle, pattern),
      cached: false,
      source: 'deterministic',
      note: msg,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }

  return {
    text: buildDeterministicBreakdown(puzzle, pattern),
    cached: false,
    source: 'deterministic',
  };
}
