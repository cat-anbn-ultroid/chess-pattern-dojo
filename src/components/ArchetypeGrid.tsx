import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  History,
  X,
  ChevronRight,
  ExternalLink,
  Play,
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
  if (mins < 60) return { label: `In ${mins}m`, isDue: false };
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return { label: `In ${hrs}h`, isDue: false };
  return { label: `In ${Math.round(hrs / 24)}d`, isDue: false };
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
  const uniqueGames = useMemo(() => new Set(puzzles.map((p) => p.game_idx)).size, [puzzles]);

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
    <div className="space-y-8">
      {/* Editorial Hero Split — NPTEL Institutional Layout */}
      <section className="rounded-lg pro-card p-6 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Editorial Column */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              <span className="inline-block w-2 h-2 rounded-full bg-[var(--accent)]" />
              <span>Personal Telemetry · {uniqueGames} Matched Games</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--ink-primary)] leading-[1.12]">
              Systematic chess pattern diagnostics, built from your own games.
            </h1>

            <p className="text-sm sm:text-[15px] text-[var(--ink-secondary)] leading-relaxed max-w-xl font-medium">
              Train single recurring failure modes in <strong className="text-[var(--ink-primary)] font-bold">Blocked Immersion</strong> until recognition drops under 4 seconds, then validate cold recall inside the <strong className="text-[var(--ink-primary)] font-bold">Blind FSRS Queue</strong> with archetype labels hidden.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                onClick={onStartBlindFsrs}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md pro-btn-primary text-sm cursor-pointer"
              >
                <span>Launch Blind FSRS Queue</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {totalDue > 0 && (
                <button
                  onClick={() =>
                    onStartCustomDrill(
                      `Due Today (${dueItems.length})`,
                      dueItems.map((i) => i.puzzle),
                      undefined,
                      true
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md pro-btn-outline text-sm cursor-pointer"
                >
                  <span>Review {totalDue} Due Now</span>
                </button>
              )}

              <span className="font-note text-base text-[var(--ink-muted)] ml-1">
                ↖ pattern names hidden until solved
              </span>
            </div>
          </div>

          {/* Right Structured Ledger Card (Fig. 01) */}
          <div className="lg:col-span-5 rounded-md pro-panel overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--border)] flex items-center justify-between">
              <span className="font-mono-chess text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                TRAINING LEDGER · 2026
              </span>
              <span className="font-mono-chess text-[11px] text-[var(--ink-muted)]">Fig. 1</span>
            </div>

            <div className="grid grid-cols-2 divide-x divide-[var(--border)] border-b border-[var(--border)]">
              <button
                type="button"
                onClick={() => toggleDrawer('due')}
                title="Inspect and drill puzzles due today"
                className={`p-4 text-left transition-colors cursor-pointer ${
                  drawerTab === 'due'
                    ? 'bg-[var(--accent-soft)]'
                    : 'hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="flex items-baseline justify-between">
                  <span className="font-mono-chess text-3xl font-bold text-[var(--accent-text)]">
                    {totalDue}
                  </span>
                  <span className="font-mono-chess text-[10px] font-bold uppercase text-[var(--ink-muted)]">
                    {drawerTab === 'due' ? 'Open' : 'View →'}
                  </span>
                </div>
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)] mt-1">
                  Due Today
                </div>
                <div className="font-note text-sm text-[var(--ink-muted)] leading-none mt-1">
                  ↖ click to inspect queue
                </div>
              </button>

              <button
                type="button"
                onClick={() => toggleDrawer('drilled')}
                title="Inspect and re-drill practiced puzzles"
                className={`p-4 text-left transition-colors cursor-pointer ${
                  drawerTab === 'drilled'
                    ? 'bg-[var(--success-soft)]'
                    : 'hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="flex items-baseline justify-between">
                  <span className="font-mono-chess text-3xl font-bold text-[var(--success-text)]">
                    {totalReviewed}
                  </span>
                  <span className="font-mono-chess text-[10px] font-bold uppercase text-[var(--ink-muted)]">
                    {drawerTab === 'drilled' ? 'Open' : 'View →'}
                  </span>
                </div>
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)] mt-1">
                  Drilled
                </div>
                <div className="font-note text-sm text-[var(--ink-muted)] leading-none mt-1">
                  ↖ FSRS history log
                </div>
              </button>
            </div>

            <div className="grid grid-cols-2 divide-x divide-[var(--border)] text-xs">
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-[var(--ink-muted)] font-semibold">Human-Fixable</span>
                <span className="font-mono-chess font-bold text-[var(--ink-primary)]">
                  {totalHumanFixable.toLocaleString()}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-[var(--ink-muted)] font-semibold">Total Positions</span>
                <span className="font-mono-chess font-bold text-[var(--ink-primary)]">
                  {puzzles.length.toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Expandable Due Today / Drilled Inspector Drawer */}
        {drawerTab && (
          <div className="mt-6 pt-6 border-t border-[var(--border)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerTab('due');
                    setShowAllRows(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold border transition-colors cursor-pointer ${
                    drawerTab === 'due'
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-text)]'
                      : 'border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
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
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold border transition-colors cursor-pointer ${
                    drawerTab === 'drilled'
                      ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success-text)]'
                      : 'border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded pro-btn-primary text-xs cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>
                      {drawerTab === 'due'
                        ? `Drill All ${dueItems.length} Due`
                        : `Re-Drill All ${drilledItems.length}`}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setDrawerTab(null)}
                  className="p-1.5 rounded border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                  title="Close panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {activeItems.length === 0 ? (
              <div className="rounded-md pro-panel p-6 text-center space-y-1">
                <p className="text-sm font-bold text-[var(--ink-primary)]">
                  {drawerTab === 'due'
                    ? 'Zero reviews currently due.'
                    : 'No puzzles practiced yet.'}
                </p>
                <p className="text-xs text-[var(--ink-muted)]">
                  Start any archetype module or launch the Blind FSRS Queue to begin scheduling.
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
                        className="flex items-center gap-2 rounded-md pro-panel hover:border-[var(--border-strong)] px-3 py-2.5 transition-colors"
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
                              <span className="font-mono-chess text-xs font-bold">
                                <span className="text-[var(--accent-text)] line-through mr-1.5">
                                  {puzzle.move_played_san}
                                </span>
                                <span className="text-[var(--success-text)]">
                                  {puzzle.best_move_san}
                                </span>
                              </span>
                              <span className="font-mono-chess text-[10px] text-[var(--ink-muted)]">
                                Game #{puzzle.game_idx}
                              </span>
                              <span
                                className={`font-mono-chess text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                                  dueInfo.isDue
                                    ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-text)]'
                                    : isMastered
                                      ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success-text)]'
                                      : 'border-[var(--border)] text-[var(--ink-muted)]'
                                }`}
                              >
                                {dueInfo.label}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 text-[11px] text-[var(--ink-muted)] mt-1 truncate">
                              <span className="truncate font-semibold">{pat?.short_name || puzzle.phase}</span>
                              <span>·</span>
                              <span className="font-mono-chess shrink-0">
                                {review.reps}x{review.lapses > 0 ? ` (${review.lapses}L)` : ''}
                              </span>
                              {solveStr && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono-chess text-[var(--ink-secondary)] shrink-0">
                                    {solveStr}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="font-mono-chess text-xs font-bold text-[var(--accent-text)]">
                              -{puzzle.wdl_drop}%
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                          </div>
                        </button>

                        <a
                          href={chessCom.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Open Game #${puzzle.game_idx} on Chess.com Analysis`}
                          className="shrink-0 inline-flex items-center justify-center p-1.5 rounded border border-[var(--border)] hover:border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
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
                    className="w-full py-1.5 text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                  >
                    {showAllRows ? 'Show fewer' : `Show all ${activeItems.length} positions`}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section Header — NPTEL Numbered Curriculum Style */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-3">
        <div>
          <div className="font-mono-chess text-[11px] font-bold uppercase tracking-widest text-[var(--accent-text)]">
            CURRICULUM · 12 FAILURE ARCHETYPES
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--ink-primary)] mt-0.5">
            Ranked by Expected Elo Recovery
          </h2>
        </div>
        <span className="font-note text-base text-[var(--ink-muted)]">
          ↳ start at 01 for fastest rating gain
        </span>
      </div>

      {/* 12 Archetype Catalog Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {patterns.map((pat, idx) => {
          const mastery = computeClusterMastery(pat.cluster_id, puzzles, reviews);
          const leakBarPct = Math.max(8, Math.round((pat.elo_leak_score / maxLeak) * 100));
          const num = String(idx + 1).padStart(2, '0');

          return (
            <article
              key={pat.cluster_id}
              className="group flex flex-col justify-between rounded-lg pro-card hover:border-[var(--border-strong)] p-5 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[var(--border)]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-chess text-xs font-bold text-[var(--accent-text)]">
                      {num}
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      {pat.dominant_phase}
                    </span>
                    {idx === 0 && (
                      <span className="font-note text-sm text-[var(--accent-text)] ml-1">
                        ↖ top leak
                      </span>
                    )}
                  </div>
                  <span className="font-mono-chess text-xs font-bold px-2 py-0.5 rounded bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-text)]">
                    -{pat.avg_wdl_drop}% WDL
                  </span>
                </div>

                <h3 className="text-[17px] font-extrabold text-[var(--ink-primary)] group-hover:text-[var(--accent-text)] transition-colors leading-snug">
                  {pat.title}
                </h3>

                <p className="mt-2 text-xs text-[var(--ink-secondary)] leading-relaxed line-clamp-2 font-medium">
                  {pat.mental_checklist}
                </p>

                {/* Tabular Metrics Strip */}
                <div className="mt-4 grid grid-cols-3 divide-x divide-[var(--border)] rounded-md pro-panel text-center">
                  <div className="py-2">
                    <div className="font-mono-chess text-sm font-bold text-[var(--ink-primary)]">
                      {pat.count}
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Total
                    </div>
                  </div>
                  <div className="py-2">
                    <div className="font-mono-chess text-sm font-bold text-[var(--success-text)]">
                      {pat.human_fixable_count}
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Fixable
                    </div>
                  </div>
                  <div className="py-2">
                    <div className="font-mono-chess text-sm font-bold text-[var(--ink-primary)]">
                      {Math.round(pat.avg_human_fixability * 100)}%
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Maia Spot
                    </div>
                  </div>
                </div>

                {/* Hairline Progress Bars */}
                <div className="mt-4 space-y-2.5">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-semibold text-[var(--ink-muted)]">Elo Bleed Share</span>
                      <span className="font-mono-chess font-bold text-[var(--ink-secondary)]">
                        {leakBarPct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--border)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent)]"
                        style={{ width: `${leakBarPct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-semibold text-[var(--ink-muted)]">
                        Mastery ({mastery.mastered}/30)
                      </span>
                      <span className="font-mono-chess font-bold text-[var(--success-text)]">
                        {mastery.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--border)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--success)] transition-all duration-500"
                        style={{ width: `${mastery.pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3.5 border-t border-[var(--border)] flex items-center justify-between gap-2">
                <span className="font-mono-chess text-[11px] font-semibold text-[var(--ink-muted)]">
                  {mastery.dueCount > 0
                    ? `${mastery.dueCount} due now`
                    : `${mastery.reviewed} practiced`}
                </span>
                <button
                  onClick={() => onStartBlocked(pat.cluster_id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md pro-btn-outline hover:!bg-[var(--accent)] hover:!text-white hover:!border-[var(--accent)] text-xs cursor-pointer transition-colors"
                >
                  <span>Blocked Drill</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
