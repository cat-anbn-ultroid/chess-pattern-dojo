import { useMemo, useState } from 'react';
import {
  Flame,
  Brain,
  Target,
  Play,
  Shuffle,
  CheckCircle2,
  Clock,
  History,
  X,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import type { PatternArchetype, Puzzle, ReviewRecord } from '../types';
import { computeClusterMastery } from '../lib/fsrsStore';
import { getChessComAnalysisUrl } from '../lib/chessCom';

interface ArchetypeGridProps {
  patterns: PatternArchetype[];
  puzzles: Puzzle[];
  reviews: Record<string, ReviewRecord>;
  onStartBlocked: (clusterId: number) => void;
  onStartBlindFsrs: () => void;
  onStartCustomDrill: (
    label: string,
    filteredPuzzles: Puzzle[],
    startPuzzle?: Puzzle,
    preserveAll?: boolean
  ) => void;
}

interface ReviewedPuzzleItem {
  puzzle: Puzzle;
  review: ReviewRecord;
}

function formatDueBadge(dueIso: string, nowMs: number): { label: string; isDue: boolean } {
  const diffMs = new Date(dueIso).getTime() - nowMs;
  if (diffMs <= 0) {
    const overdueMins = Math.floor(Math.abs(diffMs) / 60000);
    if (overdueMins < 60) return { label: 'Due now', isDue: true };
    const overdueHrs = Math.floor(overdueMins / 60);
    if (overdueHrs < 24) return { label: `Overdue ${overdueHrs}h`, isDue: true };
    return { label: `Overdue ${Math.floor(overdueHrs / 24)}d`, isDue: true };
  }
  const mins = Math.max(1, Math.round(diffMs / 60000));
  if (mins < 60) return { label: `Due in ${mins}m`, isDue: false };
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return { label: `Due in ${hrs}h`, isDue: false };
  const days = Math.round(hrs / 24);
  return { label: `Due in ${days}d`, isDue: false };
}

function formatSolveMs(ms: number | null): string | null {
  if (ms === null || Number.isNaN(ms)) return null;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60000);
  const s = Math.round((ms % 60000) / 1000);
  return `${m}m ${s}s`;
}

export function ArchetypeGrid({
  patterns,
  puzzles,
  reviews,
  onStartBlocked,
  onStartBlindFsrs,
  onStartCustomDrill,
}: ArchetypeGridProps) {
  const [drawerTab, setDrawerTab] = useState<'due' | 'drilled' | null>(null);
  const [showAllRows, setShowAllRows] = useState(false);

  const nowMs = Date.now();
  const totalHumanFixable = puzzles.filter((p) => p.maia_human_spots_best >= 0.55).length;
  const maxLeak = Math.max(1, ...patterns.map((p) => p.elo_leak_score));

  const patternsMap = useMemo(() => {
    const m = new Map<number, PatternArchetype>();
    for (const pat of patterns) m.set(pat.cluster_id, pat);
    return m;
  }, [patterns]);

  const { dueItems, drilledItems } = useMemo(() => {
    const pMap = new Map<string, Puzzle>();
    for (const p of puzzles) pMap.set(p.id, p);

    const due: ReviewedPuzzleItem[] = [];
    const drilled: ReviewedPuzzleItem[] = [];

    for (const rev of Object.values(reviews)) {
      const puz = pMap.get(rev.puzzle_id);
      if (!puz) continue;
      const item = { puzzle: puz, review: rev };
      drilled.push(item);
      if (new Date(rev.due).getTime() <= nowMs) {
        due.push(item);
      }
    }

    // Oldest due first
    due.sort((a, b) => new Date(a.review.due).getTime() - new Date(b.review.due).getTime());
    // Most recently practiced first
    drilled.sort((a, b) => {
      const ta = a.review.last_review ? new Date(a.review.last_review).getTime() : 0;
      const tb = b.review.last_review ? new Date(b.review.last_review).getTime() : 0;
      return tb - ta;
    });

    return { dueItems: due, drilledItems: drilled };
  }, [puzzles, reviews, nowMs]);

  const totalDue = dueItems.length;
  const totalReviewed = drilledItems.length;

  const activeItems = drawerTab === 'due' ? dueItems : drawerTab === 'drilled' ? drilledItems : [];
  const visibleItems = showAllRows ? activeItems : activeItems.slice(0, 20);

  const toggleDrawer = (target: 'due' | 'drilled') => {
    setShowAllRows(false);
    setDrawerTab((prev) => (prev === target ? null : target));
  };

  return (
    <div className="space-y-6">
      {/* Hero Blind-FSRS Action Strip */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#141B2D] via-[#111623] to-[#0D121D] border border-slate-800 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-medium">
              <Flame className="w-3.5 h-3.5" />
              <span>{totalHumanFixable.toLocaleString()} High-ROI Human-Fixable Leaks Ready</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Your 12 Personal Blunder Archetypes
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Drill one archetype back-to-back in <strong className="text-slate-200">Blocked Immersion</strong> until you spot the geometry in under 4 seconds, then test cold recognition in the <strong className="text-slate-200">Blind FSRS Queue</strong> (pattern names hidden).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            {/* Clickable Due Today / Drilled Pill */}
            <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-xl bg-[#0B0E14]/80 border border-slate-800/90 text-center">
              <button
                type="button"
                onClick={() => toggleDrawer('due')}
                title="View and drill puzzles due today"
                className={`px-3.5 py-2 rounded-lg transition-all cursor-pointer border ${
                  drawerTab === 'due'
                    ? 'bg-amber-500/15 border-amber-400/60 shadow-inner'
                    : 'border-transparent hover:bg-slate-800/70 hover:border-slate-700'
                }`}
              >
                <div className="font-mono-chess text-lg font-bold text-amber-400 leading-tight">
                  {totalDue}
                </div>
                <div className="text-[11px] text-slate-300 uppercase tracking-wider mt-0.5">
                  Due Today
                </div>
              </button>

              <button
                type="button"
                onClick={() => toggleDrawer('drilled')}
                title="View and re-drill practiced puzzles"
                className={`px-3.5 py-2 rounded-lg transition-all cursor-pointer border ${
                  drawerTab === 'drilled'
                    ? 'bg-emerald-500/15 border-emerald-400/60 shadow-inner'
                    : 'border-transparent hover:bg-slate-800/70 hover:border-slate-700'
                }`}
              >
                <div className="font-mono-chess text-lg font-bold text-emerald-400 leading-tight">
                  {totalReviewed}
                </div>
                <div className="text-[11px] text-slate-300 uppercase tracking-wider mt-0.5">
                  Drilled
                </div>
              </button>
            </div>

            <button
              onClick={onStartBlindFsrs}
              className="inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-all shadow-lg shadow-emerald-500/20 cursor-pointer"
            >
              <Shuffle className="w-4 h-4" />
              <span>Launch Blind FSRS Queue</span>
            </button>
          </div>
        </div>

        {/* Expandable Due Today / Drilled Inspector Drawer */}
        {drawerTab && (
          <div className="mt-5 pt-5 border-t border-slate-800/90 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerTab('due');
                    setShowAllRows(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    drawerTab === 'due'
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                      : 'bg-[#0B0E14] border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Due Today ({totalDue})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDrawerTab('drilled');
                    setShowAllRows(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    drawerTab === 'drilled'
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                      : 'bg-[#0B0E14] border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Drilled History ({totalReviewed})</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {activeItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onStartCustomDrill(
                        drawerTab === 'due'
                          ? `Due Today (${dueItems.length})`
                          : `Drilled Review (${drilledItems.length})`,
                        activeItems.map((i) => i.puzzle),
                        undefined,
                        true
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      drawerTab === 'due'
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {drawerTab === 'due'
                        ? `Drill All ${dueItems.length} Due Now`
                        : `Re-Drill All ${drilledItems.length} Practiced`}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setDrawerTab(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  title="Close panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {activeItems.length === 0 ? (
              <div className="rounded-xl bg-[#0B0E14]/80 border border-slate-800/80 p-6 text-center space-y-2">
                <p className="text-sm text-slate-300 font-medium">
                  {drawerTab === 'due'
                    ? 'All caught up — zero reviews due right now!'
                    : 'No puzzles drilled yet.'}
                </p>
                <p className="text-xs text-slate-500">
                  Start a Blocked Drill or the Blind FSRS Queue to build your spaced-repetition schedule.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
                  {visibleItems.map(({ puzzle, review }) => {
                    const pat = patternsMap.get(puzzle.cluster_id);
                    const dueInfo = formatDueBadge(review.due, nowMs);
                    const solveStr = formatSolveMs(review.last_solve_ms);
                    const chessCom = getChessComAnalysisUrl(puzzle);
                    const isMastered = review.state === 2 && review.stability >= 3;

                    return (
                      <div
                        key={puzzle.id}
                        className="flex items-center gap-2 rounded-xl bg-[#0B0E14]/85 border border-slate-800/90 hover:border-emerald-500/40 px-3 py-2.5 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onStartCustomDrill(
                              drawerTab === 'due'
                                ? `Due Today (${dueItems.length})`
                                : `Drilled Review (${drilledItems.length})`,
                              activeItems.map((i) => i.puzzle),
                              puzzle,
                              true
                            )
                          }
                          className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono-chess text-xs">
                                <span className="text-rose-400 line-through mr-1.5">
                                  {puzzle.move_played_san}
                                </span>
                                <span className="text-emerald-400 font-semibold">
                                  {puzzle.best_move_san}
                                </span>
                              </span>
                              <span className="font-mono-chess text-[10px] text-slate-500">
                                Game #{puzzle.game_idx}
                              </span>
                              <span
                                className={`font-mono-chess text-[10px] px-1.5 py-0.5 rounded ${
                                  dueInfo.isDue
                                    ? 'bg-amber-500/15 text-amber-300'
                                    : isMastered
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {dueInfo.label}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5 truncate">
                              <span className="truncate">{pat?.short_name || puzzle.phase}</span>
                              <span>·</span>
                              <span className="font-mono-chess shrink-0">
                                {review.reps}x{review.lapses > 0 ? ` (${review.lapses}L)` : ''}
                              </span>
                              {solveStr && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono-chess text-sky-400 shrink-0">
                                    {solveStr}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="font-mono-chess text-xs font-semibold text-rose-400">
                              -{puzzle.wdl_drop}%
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                          </div>
                        </button>

                        <a
                          href={chessCom.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Open Game #${puzzle.game_idx} on Chess.com Analysis`}
                          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#81B64C]/12 border border-[#81B64C]/30 hover:bg-[#81B64C]/25 text-[#A7DB6F] text-[10px] font-semibold transition-colors"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    );
                  })}
                </div>

                {activeItems.length > 20 && (
                  <button
                    type="button"
                    onClick={() => setShowAllRows((v) => !v)}
                    className="w-full py-1.5 text-xs text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer"
                  >
                    {showAllRows
                      ? 'Show fewer'
                      : `Show all ${activeItems.length} puzzles`}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 12 Archetype Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {patterns.map((pat, idx) => {
          const mastery = computeClusterMastery(pat.cluster_id, puzzles, reviews);
          const leakBarPct = Math.max(8, Math.round((pat.elo_leak_score / maxLeak) * 100));
          const isHighSeverity = pat.avg_wdl_drop >= 40;

          return (
            <div
              key={pat.cluster_id}
              className="group flex flex-col justify-between rounded-xl bg-[#131824] border border-slate-800/90 hover:border-emerald-500/50 p-5 transition-all hover:shadow-xl hover:shadow-black/40"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-chess text-xs font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      #{idx + 1}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-800/80 text-slate-300">
                      {pat.dominant_phase}
                    </span>
                  </div>
                  <span
                    className={`font-mono-chess text-xs font-semibold px-2 py-0.5 rounded ${
                      isHighSeverity
                        ? 'bg-rose-500/15 text-rose-400'
                        : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    -{pat.avg_wdl_drop}% WDL
                  </span>
                </div>

                <h2 className="text-base font-semibold text-slate-100 group-hover:text-emerald-300 transition-colors">
                  {pat.title}
                </h2>

                <p className="mt-2 text-xs text-slate-400 leading-relaxed line-clamp-2">
                  {pat.mental_checklist}
                </p>

                {/* Metrics Grid */}
                <div className="mt-4 grid grid-cols-3 gap-2 text-center rounded-lg bg-[#0D111A] border border-slate-800/70 p-2.5">
                  <div>
                    <div className="font-mono-chess text-sm font-bold text-slate-100">{pat.count}</div>
                    <div className="text-[10px] text-slate-500 uppercase">Total</div>
                  </div>
                  <div>
                    <div className="font-mono-chess text-sm font-bold text-emerald-400">
                      {pat.human_fixable_count}
                    </div>
                    <div className="text-[10px] text-slate-500 uppercase">Fixable</div>
                  </div>
                  <div>
                    <div className="font-mono-chess text-sm font-bold text-sky-400">
                      {Math.round(pat.avg_human_fixability * 100)}%
                    </div>
                    <div className="text-[10px] text-slate-500 uppercase">Maia Spot</div>
                  </div>
                </div>

                {/* Elo Leak & Mastery Bars */}
                <div className="mt-4 space-y-2">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Target className="w-3 h-3 text-rose-400" /> Elo Bleed Share
                      </span>
                      <span className="font-mono-chess text-slate-300">{leakBarPct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500"
                        style={{ width: `${leakBarPct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Mastery ({mastery.mastered}/30)
                      </span>
                      <span className="font-mono-chess text-emerald-400">{mastery.pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${mastery.pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <div className="text-xs text-slate-400 flex items-center gap-1.5">
                  <Brain className="w-3.5 h-3.5 text-slate-500" />
                  <span>{mastery.dueCount > 0 ? `${mastery.dueCount} due now` : `${mastery.reviewed} practiced`}</span>
                </div>
                <button
                  onClick={() => onStartBlocked(pat.cluster_id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Blocked Drill</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}