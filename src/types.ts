export interface PatternArchetype {
  cluster_id: number;
  short_name: string;
  title: string;
  mental_checklist: string;
  count: number;
  human_fixable_count: number;
  avg_wdl_drop: number;
  avg_human_fixability: number;
  dominant_phase: 'Opening' | 'Middlegame' | 'Endgame' | string;
  top_tags: string[];
  elo_leak_score: number;
  exemplar_puzzle_ids: string[];
}

export interface Puzzle {
  id: string;
  game_idx: number;
  cluster_id: number;
  phase: 'Opening' | 'Middlegame' | 'Endgame' | string;
  my_color: 'white' | 'black';
  ply: number;
  fen: string;
  move_played_uci: string;
  move_played_san: string;
  best_move_uci: string;
  best_move_san: string;
  refutation_uci: string;
  refutation_san: string;
  wdl_drop: number;
  severity: 'blunder' | 'mistake' | string;
  maia_human_spots_best: number;
  fixable_priority: number;
  tags: string[];
  spotlight_squares: string[];
  ghost_twin_ids: string[];
}

export interface ReviewRecord {
  puzzle_id: string;
  cluster_id: number;
  due: string; // ISO string
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number; // 0=New, 1=Learning, 2=Review, 3=Relearning
  last_review: string | null;
  last_solve_ms: number | null;
}

export type DojoMode = 'blocked' | 'blind_fsrs';

export type AIProvider = 'groq' | 'gemini' | 'none';

export interface AIConfig {
  provider: AIProvider;
  apiKey: string;
  model: string;
}

export interface EngineEval {
  cp: number | null;     // centipawns from White POV
  mate: number | null;   // mate in N from White POV
  depth: number;
  bestMove: string | null;
}
