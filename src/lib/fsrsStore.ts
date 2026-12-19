import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type Grade,
} from 'ts-fsrs';
import type { Puzzle, ReviewRecord } from '../types';

const scheduler = fsrs(
  generatorParameters({
    enable_fuzz: true,
    maximum_interval: 180,
  })
);

export type FsrsGrade = 'again' | 'hard' | 'good' | 'easy';

const GRADE_MAP: Record<FsrsGrade, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

function recordToCard(rec?: ReviewRecord): Card {
  if (!rec) return createEmptyCard(new Date());
  return {
    due: new Date(rec.due),
    stability: rec.stability,
    difficulty: rec.difficulty,
    elapsed_days: rec.elapsed_days,
    scheduled_days: rec.scheduled_days,
    learning_steps: rec.learning_steps ?? 0,
    reps: rec.reps,
    lapses: rec.lapses,
    state: rec.state as State,
    last_review: rec.last_review ? new Date(rec.last_review) : undefined,
  };
}

export function schedulePuzzleReview(
  puzzle: Puzzle,
  existing: ReviewRecord | undefined,
  grade: FsrsGrade,
  solveMs: number
): ReviewRecord {
  const now = new Date();
  const baseCard = recordToCard(existing);
  const result = scheduler.next(baseCard, now, GRADE_MAP[grade]);
  const c = result.card;

  return {
    puzzle_id: puzzle.id,
    cluster_id: puzzle.cluster_id,
    due: c.due.toISOString(),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps ?? 0,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: now.toISOString(),
    last_solve_ms: Math.round(solveMs),
  };
}

export function previewIntervals(existing?: ReviewRecord): Record<FsrsGrade, string> {
  const now = new Date();
  const baseCard = recordToCard(existing);
  const fmt = (due: Date) => {
    const mins = Math.max(1, Math.round((due.getTime() - now.getTime()) / 60000));
    if (mins < 60) return `${mins}m`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    const days = Math.round(hrs / 24);
    if (days < 30) return `${days}d`;
    return `${(days / 30).toFixed(1)}mo`;
  };
  return {
    again: fmt(scheduler.next(baseCard, now, Rating.Again).card.due),
    hard: fmt(scheduler.next(baseCard, now, Rating.Hard).card.due),
    good: fmt(scheduler.next(baseCard, now, Rating.Good).card.due),
    easy: fmt(scheduler.next(baseCard, now, Rating.Easy).card.due),
  };
}

export function buildDojoQueue(
  puzzles: Puzzle[],
  reviews: Record<string, ReviewRecord>,
  opts: {
    mode: 'blocked' | 'blind_fsrs';
    clusterId: number | null;
    humanFixableOnly: boolean;
  }
): Puzzle[] {
  const now = Date.now();
  let pool = puzzles.filter((p) => {
    if (opts.humanFixableOnly && p.maia_human_spots_best < 0.55) return false;
    if (opts.mode === 'blocked' && opts.clusterId !== null && p.cluster_id !== opts.clusterId) {
      return false;
    }
    return true;
  });

  if (pool.length === 0) {
    pool = opts.clusterId !== null ? puzzles.filter((p) => p.cluster_id === opts.clusterId) : puzzles;
  }

  const due: Puzzle[] = [];
  const unseen: Puzzle[] = [];
  const future: Puzzle[] = [];

  for (const p of pool) {
    const rec = reviews[p.id];
    if (!rec) {
      unseen.push(p);
    } else if (new Date(rec.due).getTime() <= now) {
      due.push(p);
    } else {
      future.push(p);
    }
  }

  // Due cards sorted oldest-due first
  due.sort((a, b) => new Date(reviews[a.id].due).getTime() - new Date(reviews[b.id].due).getTime());
  // Unseen sorted by highest Elo impact (fixable_priority)
  unseen.sort((a, b) => b.fixable_priority - a.fixable_priority);

  if (opts.mode === 'blind_fsrs') {
    // Interleave across archetypes so the brain has to recognize the motif cold
    const interleavedUnseen: Puzzle[] = [];
    const byCluster = new Map<number, Puzzle[]>();
    for (const p of unseen) {
      const arr = byCluster.get(p.cluster_id) || [];
      arr.push(p);
      byCluster.set(p.cluster_id, arr);
    }
    const buckets = Array.from(byCluster.values());
    let added = true;
    while (added && interleavedUnseen.length < 150) {
      added = false;
      for (const b of buckets) {
        const next = b.shift();
        if (next) {
          interleavedUnseen.push(next);
          added = true;
        }
      }
    }
    return [...due, ...interleavedUnseen, ...future.slice(0, 20)];
  }

  return [...due, ...unseen, ...future];
}

export function computeClusterMastery(
  clusterId: number,
  puzzles: Puzzle[],
  reviews: Record<string, ReviewRecord>
): { mastered: number; reviewed: number; dueCount: number; pct: number } {
  const now = Date.now();
  const sub = puzzles.filter((p) => p.cluster_id === clusterId && p.maia_human_spots_best >= 0.55);
  const target = Math.max(1, Math.min(sub.length, 30)); // Mastery milestone: 30 top fixable puzzles per archetype
  let mastered = 0;
  let reviewed = 0;
  let dueCount = 0;

  for (const p of sub) {
    const rec = reviews[p.id];
    if (rec) {
      reviewed += 1;
      if (rec.state === State.Review && rec.stability >= 3) mastered += 1;
      if (new Date(rec.due).getTime() <= now) dueCount += 1;
    }
  }
  return {
    mastered,
    reviewed,
    dueCount,
    pct: Math.min(100, Math.round((mastered / target) * 100)),
  };
}
