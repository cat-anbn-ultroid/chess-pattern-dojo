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
  const tagsClean = puzzle.tags.map((t) => t.replace(/_/g, ' ')).join(', ');
  const refPart = puzzle.refutation_san
    ? `Opponent refutes it immediately with **${puzzle.refutation_san}**.`
    : 'This surrenders the decisive advantage immediately.';
  const checklist = pattern?.mental_checklist
    ? `

**Mental Rule:** ${pattern.mental_checklist}`
    : '';

  return (
    `You played **${puzzle.move_played_san}** as ${puzzle.my_color}, dropping **${puzzle.wdl_drop}%** win probability (${tagsClean}). ` +
    `${refPart} Playing **${puzzle.best_move_san}** keeps you in control.${checklist}`
  );
}

export async function fetchGroundedCoachExplanation(
  puzzle: Puzzle,
  pattern: PatternArchetype | undefined,
  cfg: AIConfig
): Promise<{ text: string; cached: boolean; source: string }> {
  const cacheKey = `${puzzle.fen}|${puzzle.move_played_uci}`;
  const cached = await getCachedExplanation(cacheKey);
  if (cached) {
    return { text: cached, cached: true, source: 'cache' };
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
    'You are a sharp, concise chess coach helping a player eliminate recurring visual blunder patterns. ' +
    'ONLY use the verified chess facts in the JSON dossier—NEVER invent board squares, pieces, or moves not stated in the dossier. ' +
    'Reply in 3 tight bullets (max 80 words total): ' +
    '1) Why the played move fails (cite the refutation). ' +
    '2) What visual cue screams the best move. ' +
    '3) A 1-sentence anti-blunder trigger to remember next game.';

  try {
    let text = '';
    if (cfg.provider === 'groq') {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model || 'llama-3.3-70b-versatile',
          temperature: 0.25,
          max_tokens: 220,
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: JSON.stringify(dossier) }] }],
          generationConfig: { temperature: 0.25, maxOutputTokens: 220 },
        }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
    }

    if (text) {
      await saveCachedExplanation(cacheKey, puzzle.fen, puzzle.move_played_uci, text, cfg.model);
      return { text, cached: false, source: cfg.provider };
    }
  } catch (err) {
    console.warn('[aiCoach] API call failed, using verified deterministic breakdown:', err);
  }

  return {
    text: buildDeterministicBreakdown(puzzle, pattern),
    cached: false,
    source: 'deterministic',
  };
}
