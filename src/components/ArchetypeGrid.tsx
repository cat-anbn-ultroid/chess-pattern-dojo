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

    due.sort((a, b) => new Date(a.review.due).getTime() - new Date(b.review.due).getTime());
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
      {/* Hero Moonlit Castle Banner */}
      <div className="relative overflow-hidden rounded-2xl castle-glass-strong p-6">
        <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#F3C669]/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-red-700/15 blur-3xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F3C669]/15 border border-[#F3C669]/40 text-[#F3C669] text-xs font-extrabold tracking-wide">
              <Flame className="w-3.5 h-3.5 text-red-400" />
              <span>{totalHumanFixable.toLocaleString()} HIGH-ROI HUMAN-FIXABLE LEAKS READY</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#FFF7E6] drop-shadow">
              Your 12 Personal Blunder Archetypes
            </h1>
            <p className="font-hand text-xl text-[#E5DAC4] leading-snug">
              Drill one archetype back-to-back in Blocked Immersion until you spot the geometry in under 4 seconds, then test cold recognition in the Blind FSRS Queue (pattern names hidden).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            {/* Clickable Due Today / Drilled Pill */}
            <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-xl bg-[#0B0F1A]/85 border border-[#F3C669]/30 text-center">
              <button
                type="button"
                onClick={() => toggleDrawer('due')}
                title="View and drill puzzles due today"
                className={`px-3.5 py-2 rounded-lg transition-all cursor-pointer border ${
                  drawerTab === 'due'
                    ? 'bg-[#F3C669]/20 border-[#F3C669]/70 shadow-inner'
                    : 'border-transparent hover:bg-[#1B2234]/80 hover:border-[#F3C669]/30'
                }`}
              >
                <div className="font-mono-chess text-xl font-extrabold text-[#F3C669] leading-tight">
                  {totalDue}
                </div>
                <div className="font-hand text-sm text-[#E5DAC4] tracking-wide">
                  Due Today
                </div>
              </button>

              <button
                type="button"
                onClick={() => toggleDrawer('drilled')}
                title="View and re-drill practiced puzzles"
                className={`px-3.5 py-2 rounded-lg transition-all cursor-pointer border ${
                  drawerTab === 'drilled'
                    ? 'bg-lime-500/20 border-lime-400/70 shadow-inner'
                    : 'border-transparent hover:bg-[#1B2234]/80 hover:border-lime-400/30'
                }`}
              >
                <div className="font-mono-chess text-xl font-extrabold text-lime-400 leading-tight">
                  {totalReviewed}
                </div>
                <div className="font-hand text-sm text-[#E5DAC4] tracking-wide">
                  Drilled
                </div>
              </button>
            </div>

            <button
              onClick={onStartBlindFsrs}
              className="inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-xl bg-gradient-to-r from-[#E6B34B] via-[#F3C669] to-[#D99B26] hover:brightness-110 text-[#121622] font-black text-sm tracking-wide transition-all lantern-glow cursor-pointer"
            >
              <Shuffle className="w-4 h-4 stroke-[2.5]" />
              <span>LAUNCH BLIND FSRS</span>
            </button>
          </div>
        </div>

        {/* Expandable Due Today / Drilled Inspector Drawer */}
        {drawerTab && (
          <div className="relative mt-5 pt-5 border-t border-[#F3C669]/25 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerTab('due');
                    setShowAllRows(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                    drawerTab === 'due'
                      ? 'bg-[#F3C669]/20 border-[#F3C669]/60 text-[#F3C669]'
                      : 'bg-[#0B0F1A]/80 border-[#F3C669]/20 text-[#B8AE9A] hover:text-[#FFF7E6]'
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
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                    drawerTab === 'drilled'
                      ? 'bg-lime-500/20 border-lime-400/60 text-lime-300'
                      : 'bg-[#0B0F1A]/80 border-[#F3C669]/20 text-[#B8AE9A] hover:text-[#FFF7E6]'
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
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                      drawerTab === 'due'
                        ? 'bg-[#F3C669] hover:bg-[#FAD687] text-[#121622]'
                        : 'bg-lime-400 hover:bg-lime-300 text-[#121622]'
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
                  className="p-1.5 rounded-lg text-[#B8AE9A] hover:text-white hover:bg-white/10 cursor-pointer"
                  title="Close panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {activeItems.length === 0 ? (
              <div className="rounded-xl bg-[#0B0F1A]/80 border border-[#F3C669]/20 p-6 text-center space-y-1.5">
                <p className="text-sm text-[#FFF5DD] font-extrabold">
                  {drawerTab === 'due'
                    ? 'All caught up — zero reviews due right now!'
                    : 'No puzzles drilled yet.'}
                </p>
                <p className="font-hand text-base text-[#B8AE9A]">
                  Start a Blocked Drill or the Blind FSRS Queue to build your spaced-repetition scroll.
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
                        className="flex items-center gap-2 rounded-xl bg-[#0B0F1A]/85 border border-[#F3C669]/20 hover:border-[#F3C669]/60 px-3 py-2.5 transition-colors"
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
                                <span className="text-red-400 line-through mr-1.5">
                                  {puzzle.move_played_san}
                                </span>
                                <span className="text-lime-400 font-extrabold">
                                  {puzzle.best_move_san}
                                </span>
                              </span>
                              <span className="font-mono-chess text-[10px] text-[#A89F8D]">
                                Game #{puzzle.game_idx}
                              </span>
                              <span
                                className={`font-mono-chess text-[10px] px-1.5 py-0.5 rounded ${
                                  dueInfo.isDue
                                    ? 'bg-[#F3C669]/20 text-[#F3C669]'
                                    : isMastered
                                      ? 'bg-lime-500/20 text-lime-300'
                                      : 'bg-white/10 text-[#D8CEBC]'
                                }`}
                              >
                                {dueInfo.label}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 font-hand text-base text-[#D8CEBC] leading-tight mt-0.5 truncate">
                              <span className="truncate">{pat?.short_name || puzzle.phase}</span>
                              <span>·</span>
                              <span className="font-mono-chess text-[11px] shrink-0">
                                {review.reps}x{review.lapses > 0 ? ` (${review.lapses}L)` : ''}
                              </span>
                              {solveStr && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono-chess text-[11px] text-[#F3C669] shrink-0">
                                    {solveStr}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="font-mono-chess text-xs font-extrabold text-red-400">
                              -{puzzle.wdl_drop}%
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-[#A89F8D]" />
                          </div>
                        </button>

                        <a
                          href={chessCom.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Open Game #${puzzle.game_idx} on Chess.com Analysis`}
                          className="shrink-0 inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-lime-500/15 border border-lime-400/35 hover:bg-lime-500/25 text-lime-300 text-[10px] font-extrabold transition-colors"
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
                    className="w-full py-1.5 font-hand text-base text-[#D8CEBC] hover:text-[#F3C669] transition-colors cursor-pointer"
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
              className="group flex flex-col justify-between rounded-2xl castle-glass hover:border-[#F3C669]/65 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-2xl hover:shadow-black/60"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-chess text-xs font-extrabold px-2 py-0.5 rounded-md bg-[#F3C669]/15 border border-[#F3C669]/35 text-[#F3C669]">
                      #{idx + 1}
                    </span>
                    <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-white/10 text-[#E5DAC4] uppercase tracking-wider">
                      {pat.dominant_phase}
                    </span>
                  </div>
                  <span
                    className={`font-mono-chess text-xs font-extrabold px-2 py-0.5 rounded-md border ${
                      isHighSeverity
                        ? 'bg-red-600/20 border-red-500/40 text-red-300'
                        : 'bg-[#F3C669]/15 border-[#F3C669]/35 text-[#F3C669]'
                    }`}
                  >
                    -{pat.avg_wdl_drop}% WDL
                  </span>
                </div>

                <h2 className="text-lg font-black text-[#FFF7E6] group-hover:text-[#F3C669] transition-colors leading-snug">
                  {pat.title}
                </h2>

                <p className="mt-2 font-hand text-[17px] text-[#D8CEBC] leading-snug line-clamp-2">
                  {pat.mental_checklist}
                </p>

                {/* Metrics Grid */}
                <div className="mt-4 grid grid-cols-3 gap-2 text-center rounded-xl bg-[#0A0E18]/80 border border-[#F3C669]/15 p-2.5">
                  <div>
                    <div className="font-mono-chess text-sm font-extrabold text-[#FFF7E6]">
                      {pat.count}
                    </div>
                    <div className="font-hand text-sm text-[#A89F8D] leading-none mt-0.5">
                      Total
                    </div>
                  </div>
                  <div>
                    <div className="font-mono-chess text-sm font-extrabold text-lime-400">
                      {pat.human_fixable_count}
                    </div>
                    <div className="font-hand text-sm text-[#A89F8D] leading-none mt-0.5">
                      Fixable
                    </div>
                  </div>
                  <div>
                    <div className="font-mono-chess text-sm font-extrabold text-[#F3C669]">
                      {Math.round(pat.avg_human_fixability * 100)}%
                    </div>
                    <div className="font-hand text-sm text-[#A89F8D] leading-none mt-0.5">
                      Maia Spot
                    </div>
                  </div>
                </div>

                {/* Elo Leak & Mastery Bars */}
                <div className="mt-4 space-y-2.5">
                  <div>
                    <div className="flex justify-between items-center text-xs mb-1">
                      <span className="inline-flex items-center gap-1 font-hand text-base text-[#D8CEBC]">
                        <Target className="w-3.5 h-3.5 text-red-400" /> Elo Bleed Share
                      </span>
                      <span className="font-mono-chess text-xs text-[#FFF7E6]">{leakBarPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0A0E18] border border-white/5 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#D99B26] via-red-600 to-red-500"
                        style={{ width: `${leakBarPct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-center text-xs mb-1">
                      <span className="inline-flex items-center gap-1 font-hand text-base text-[#D8CEBC]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-lime-400" /> Mastery ({mastery.mastered}/30)
                      </span>
                      <span className="font-mono-chess text-xs text-lime-400">{mastery.pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0A0E18] border border-white/5 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-lime-600 to-lime-400 transition-all duration-500"
                        style={{ width: `${mastery.pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-[#F3C669]/18 flex items-center justify-between gap-2">
                <div className="font-hand text-base text-[#D8CEBC] flex items-center gap-1.5">
                  <Brain className="w-4 h-4 text-[#F3C669]/80" />
                  <span>
                    {mastery.dueCount > 0 ? `${mastery.dueCount} due now` : `${mastery.reviewed} practiced`}
                  </span>
                </div>
                <button
                  onClick={() => onStartBlocked(pat.cluster_id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-red-800 to-red-700 hover:from-[#E6B34B] hover:to-[#F3C669] hover:text-[#121622] text-[#FFF7E6] border border-[#F3C669]/35 text-xs font-black tracking-wide transition-all cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>BLOCKED DRILL</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
