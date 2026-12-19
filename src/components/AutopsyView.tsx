import { useEffect, useMemo, useState } from 'react';
import { Play, X, ChevronRight, Crosshair, ExternalLink, CheckCircle2 } from 'lucide-react';
import { getChessComAnalysisUrl } from '../lib/chessCom';
import type { PatternArchetype, Puzzle } from '../types';

type GamePhase = 'Opening' | 'Middlegame' | 'Endgame';
type PhaseFilter = 'All' | GamePhase;

interface AutopsyViewProps {
  patterns: PatternArchetype[];
  puzzles: Puzzle[];
  solvedIds: Set<string>;
  onStartBlocked: (clusterId: number) => void;
  onStartCustomDrill: (
    label: string,
    filteredPuzzles: Puzzle[],
    startPuzzle?: Puzzle,
    preserveAll?: boolean,
    originTab?: 'archetypes' | 'autopsy'
  ) => void;
}

interface SquareBucket {
  All: Puzzle[];
  Opening: Puzzle[];
  Middlegame: Puzzle[];
  Endgame: Puzzle[];
}

const HEATMAP_UI_KEY = 'ghodabkl_heatmap_ui_v1';
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const GAME_PHASES: readonly GamePhase[] = ['Opening', 'Middlegame', 'Endgame'];
const PHASE_TABS: readonly PhaseFilter[] = ['All', 'Opening', 'Middlegame', 'Endgame'];

const PHASE_RGB: Record<PhaseFilter, string> = {
  All: '201, 7, 57',
  Opening: '217, 119, 6',
  Middlegame: '201, 7, 57',
  Endgame: '2, 132, 199',
};

const PHASE_BADGE: Record<GamePhase, string> = {
  Opening: 'bg-[var(--warn-soft)] text-[var(--warn-text)] border-[var(--warn-border)]',
  Middlegame: 'bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent-border)]',
  Endgame: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
};

function avgWdl(list: Puzzle[]): string {
  if (list.length === 0) return '0.0';
  const sum = list.reduce((acc, p) => acc + p.wdl_drop, 0);
  return (sum / list.length).toFixed(1);
}

function loadHeatmapUiState(): { phaseFilter: PhaseFilter; selectedSquare: string | null } {
  try {
    const raw = localStorage.getItem(HEATMAP_UI_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { phaseFilter?: string; selectedSquare?: string | null };
      const pf = PHASE_TABS.includes(parsed.phaseFilter as PhaseFilter)
        ? (parsed.phaseFilter as PhaseFilter)
        : 'All';
      const sq =
        typeof parsed.selectedSquare === 'string' && parsed.selectedSquare.length === 2
          ? parsed.selectedSquare
          : null;
      return { phaseFilter: pf, selectedSquare: sq };
    }
  } catch {
    // ignore
  }
  return { phaseFilter: 'All', selectedSquare: null };
}

export function AutopsyView({
  patterns,
  puzzles,
  solvedIds,
  onStartBlocked,
  onStartCustomDrill,
}: AutopsyViewProps) {
  const initialUi = useMemo(() => loadHeatmapUiState(), []);
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>(initialUi.phaseFilter);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(initialUi.selectedSquare);
  const [showAllSquareRows, setShowAllSquareRows] = useState(false);

  // Remember selected square & phase filter across navigation and reloads
  useEffect(() => {
    try {
      localStorage.setItem(
        HEATMAP_UI_KEY,
        JSON.stringify({ phaseFilter, selectedSquare })
      );
    } catch {
      // ignore
    }
  }, [phaseFilter, selectedSquare]);

  const uniqueGames = useMemo(() => new Set(puzzles.map((p) => p.game_idx)).size, [puzzles]);

  const patternsMap = useMemo(() => {
    const m = new Map<number, PatternArchetype>();
    for (const pat of patterns) m.set(pat.cluster_id, pat);
    return m;
  }, [patterns]);

  const squareIndex = useMemo(() => {
    const map: Record<string, SquareBucket> = {};
    for (const p of puzzles) {
      const sq = p.move_played_uci.slice(2, 4);
      if (sq.length !== 2) continue;
      if (!map[sq]) {
        map[sq] = { All: [], Opening: [], Middlegame: [], Endgame: [] };
      }
      map[sq].All.push(p);
      if (p.phase === 'Opening' || p.phase === 'Middlegame' || p.phase === 'Endgame') {
        map[sq][p.phase].push(p);
      }
    }
    for (const bucket of Object.values(map)) {
      bucket.All.sort((a, b) => b.fixable_priority - a.fixable_priority);
      bucket.Opening.sort((a, b) => b.fixable_priority - a.fixable_priority);
      bucket.Middlegame.sort((a, b) => b.fixable_priority - a.fixable_priority);
      bucket.Endgame.sort((a, b) => b.fixable_priority - a.fixable_priority);
    }
    return map;
  }, [puzzles]);

  const maxHeat = useMemo(() => {
    let m = 1;
    for (const bucket of Object.values(squareIndex)) {
      const c = bucket[phaseFilter].length;
      if (c > m) m = c;
    }
    return m;
  }, [squareIndex, phaseFilter]);

  const stats = useMemo(() => {
    const phaseMap: Record<GamePhase, { count: number; wdl: number; solved: number }> = {
      Opening: { count: 0, wdl: 0, solved: 0 },
      Middlegame: { count: 0, wdl: 0, solved: 0 },
      Endgame: { count: 0, wdl: 0, solved: 0 },
    };
    let whiteCount = 0;
    let blackCount = 0;
    let blunders = 0;
    let mistakes = 0;
    let totalSolved = 0;

    for (const p of puzzles) {
      const isSolved = solvedIds.has(p.id);
      if (isSolved) totalSolved += 1;
      if (p.phase === 'Opening' || p.phase === 'Middlegame' || p.phase === 'Endgame') {
        phaseMap[p.phase].count += 1;
        phaseMap[p.phase].wdl += p.wdl_drop;
        if (isSolved) phaseMap[p.phase].solved += 1;
      }
      if (p.my_color === 'white') whiteCount += 1;
      else blackCount += 1;
      if (p.severity === 'blunder') blunders += 1;
      else mistakes += 1;
    }
    return { phaseMap, whiteCount, blackCount, blunders, mistakes, totalSolved };
  }, [puzzles, solvedIds]);

  const activePhaseTotal =
    phaseFilter === 'All' ? puzzles.length : stats.phaseMap[phaseFilter].count;
  const activePhaseSolved =
    phaseFilter === 'All' ? stats.totalSolved : stats.phaseMap[phaseFilter].solved;
  const activePhasePct =
    activePhaseTotal > 0 ? Math.round((activePhaseSolved / activePhaseTotal) * 100) : 0;

  const selectedBucket = selectedSquare ? squareIndex[selectedSquare] : null;
  const activeSquarePuzzles = selectedBucket ? selectedBucket[phaseFilter] : [];
  const activeSquareUnsolved = useMemo(
    () => activeSquarePuzzles.filter((p) => !solvedIds.has(p.id)),
    [activeSquarePuzzles, solvedIds]
  );
  const activeSquareSolvedCount = activeSquarePuzzles.length - activeSquareUnsolved.length;
  const activeSquareSolvedPct =
    activeSquarePuzzles.length > 0
      ? Math.round((activeSquareSolvedCount / activeSquarePuzzles.length) * 100)
      : 0;

  const visibleRows = showAllSquareRows ? activeSquarePuzzles : activeSquarePuzzles.slice(0, 12);

  const handleSquareClick = (sq: string) => {
    setShowAllSquareRows(false);
    setSelectedSquare((prev) => (prev === sq ? null : sq));
  };

  return (
    <div className="space-y-6">
      {/* Structured KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          code="01"
          label="Errors Analyzed"
          value={puzzles.length.toLocaleString()}
          sub={`Across ${uniqueGames} matched games`}
          accent="text-[var(--ink-primary)]"
        />
        <KpiCard
          code="02"
          label="Severe Blunders (>=20%)"
          value={stats.blunders.toLocaleString()}
          sub={`${stats.mistakes} major mistakes`}
          accent="text-[var(--accent-text)]"
        />
        <KpiCard
          code="03"
          label="Positions Cleared"
          value={`${stats.totalSolved.toLocaleString()}`}
          sub={`${Math.round((stats.totalSolved / Math.max(1, puzzles.length)) * 100)}% of full blunder map`}
          accent="text-[var(--success-text)]"
        />
        <KpiCard
          code="04"
          label="White / Black Split"
          value={`${stats.whiteCount} / ${stats.blackCount}`}
          sub={stats.blackCount > stats.whiteCount ? 'Higher leak rate as Black' : 'Higher leak rate as White'}
          accent="text-[var(--ink-primary)]"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Interactive 8x8 Blunder Destination Heatmap */}
        <div className="lg:col-span-6 rounded-lg pro-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--border)]">
            <div>
              <div className="font-mono-chess text-[10px] font-bold uppercase tracking-widest text-[var(--accent-text)]">
                FIG. 03 · SPATIAL DISTRIBUTION
              </div>
              <h2 className="text-lg font-extrabold text-[var(--ink-primary)] mt-0.5">
                8×8 Blunder Destination Heatmap
              </h2>
            </div>
            <div className="text-right shrink-0">
              <div className="font-mono-chess text-xs font-bold text-[var(--success-text)]">
                {activePhaseSolved}/{activePhaseTotal} cleared
              </div>
              <div className="font-note text-sm text-[var(--ink-muted)] leading-none mt-0.5">
                ↙ click any square
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-4 gap-1 p-1 rounded-md pro-panel">
              {PHASE_TABS.map((tab) => {
                const count = tab === 'All' ? puzzles.length : stats.phaseMap[tab].count;
                const isActive = phaseFilter === tab;
                return (
                  <button
                    key={tab}
                    onClick={() => {
                      setPhaseFilter(tab);
                      setShowAllSquareRows(false);
                    }}
                    className={`flex flex-col items-center py-1.5 px-1 rounded text-xs font-bold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <span>{tab}</span>
                    <span className={`font-mono-chess text-[10px] ${isActive ? 'opacity-85' : 'opacity-70'}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Subtle overall heatmap progress hairline */}
            <div className="flex items-center gap-2.5 px-0.5">
              <div className="flex-1 h-[3px] rounded-full bg-[var(--border)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--success)] transition-all duration-500"
                  style={{ width: `${activePhasePct}%` }}
                />
              </div>
              <span className="font-mono-chess text-[10px] font-semibold text-[var(--ink-muted)] shrink-0">
                {activePhasePct}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-8 gap-1 aspect-square max-w-[430px] mx-auto">
            {RANKS.map((r) =>
              FILES.map((f) => {
                const sq = `${f}${r}`;
                const bucket = squareIndex[sq];
                const list = bucket ? bucket[phaseFilter] : [];
                const count = list.length;
                const totalAll = bucket ? bucket.All.length : 0;
                const solvedOnSq = count > 0 ? list.reduce((acc, p) => acc + (solvedIds.has(p.id) ? 1 : 0), 0) : 0;
                const solvedPct = count > 0 ? Math.round((solvedOnSq / count) * 100) : 0;
                const fullyCleared = count > 0 && solvedOnSq === count;

                const intensity = count / maxHeat;
                const isSelected = selectedSquare === sq;

                const opPct = totalAll ? (bucket.Opening.length / totalAll) * 100 : 0;
                const midPct = totalAll ? (bucket.Middlegame.length / totalAll) * 100 : 0;
                const endPct = totalAll ? (bucket.Endgame.length / totalAll) * 100 : 0;

                const useLightInk = count > 0 && intensity > 0.35;

                return (
                  <button
                    key={sq}
                    type="button"
                    disabled={totalAll === 0}
                    onClick={() => handleSquareClick(sq)}
                    title={
                      bucket
                        ? `${sq}: ${count} ${phaseFilter === 'All' ? 'total' : phaseFilter} blunders · ${solvedOnSq}/${count} solved (${solvedPct}%)`
                        : `${sq}: 0 blunders`
                    }
                    className={`relative rounded flex flex-col items-center justify-center overflow-hidden border transition-all ${
                      totalAll > 0 ? 'cursor-pointer hover:scale-105 hover:z-10' : 'opacity-40 cursor-default'
                    } ${
                      isSelected
                        ? 'ring-2 ring-[var(--accent)] border-[var(--ink-primary)] scale-105 z-10'
                        : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                    }`}
                    style={{
                      backgroundColor:
                        count === 0
                          ? 'var(--surface-subtle)'
                          : `rgba(${PHASE_RGB[phaseFilter]}, ${0.14 + intensity * 0.78})`,
                    }}
                  >
                    {/* Subtle top-edge emerald progress bar for solved blunders on this square */}
                    {solvedOnSq > 0 && (
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-black/20">
                        <div
                          className="h-full bg-emerald-400 transition-all duration-500"
                          style={{ width: `${Math.max(10, solvedPct)}%` }}
                        />
                      </div>
                    )}

                    {/* Tiny subtle emerald dot when 100% cleared */}
                    {fullyCleared && (
                      <span
                        className="pointer-events-none absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-sm"
                        aria-label="Square cleared"
                      />
                    )}

                    <span
                      className="font-mono-chess text-[9px] leading-none"
                      style={{ color: useLightInk ? 'rgba(255,255,255,0.82)' : 'var(--ink-muted)' }}
                    >
                      {sq}
                    </span>
                    <span
                      className="font-mono-chess text-xs font-bold mt-0.5 leading-none"
                      style={{ color: useLightInk ? '#ffffff' : 'var(--ink-primary)' }}
                    >
                      {count}
                    </span>

                    {phaseFilter === 'All' && totalAll > 0 && (
                      <div className="absolute inset-x-0 bottom-0 h-[3px] flex">
                        <div className="bg-amber-500" style={{ width: `${opPct}%` }} />
                        <div className="bg-[#C90739]" style={{ width: `${midPct}%` }} />
                        <div className="bg-sky-500" style={{ width: `${endPct}%` }} />
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[11px] font-semibold text-[var(--ink-muted)]">
            {phaseFilter === 'All' && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2 rounded-sm bg-amber-500" /> Opening
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2 rounded-sm bg-[#C90739]" /> Middlegame
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2 rounded-sm bg-sky-500" /> Endgame
                </span>
              </>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-[3px] rounded-full bg-emerald-400" /> Top edge = solved progress
            </span>
          </div>

          {selectedSquare && selectedBucket && (
            <div className="mt-2 rounded-md pro-panel p-4 space-y-4 border-[var(--accent-border)]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Crosshair className="w-4 h-4 text-[var(--accent-text)]" />
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--ink-primary)]">
                      Square <span className="font-mono-chess text-[var(--accent-text)]">{selectedSquare}</span>{' '}
                      <span className="font-semibold text-[var(--ink-muted)]">
                        · {activeSquareSolvedCount}/{activeSquarePuzzles.length} cleared ({activeSquareSolvedPct}%)
                      </span>
                    </h3>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedSquare(null)}
                  className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                  title="Close square panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Subtle square mastery progress bar */}
              {activeSquarePuzzles.length > 0 && (
                <div className="h-1.5 rounded-full bg-[var(--border)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--success)] transition-all duration-500"
                    style={{ width: `${activeSquareSolvedPct}%` }}
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                {GAME_PHASES.map((ph) => {
                  const list = selectedBucket[ph];
                  const solvedInPh = list.reduce((acc, p) => acc + (solvedIds.has(p.id) ? 1 : 0), 0);
                  const pct = Math.round((list.length / Math.max(1, selectedBucket.All.length)) * 100);
                  const isSelectedPhase = phaseFilter === ph;
                  return (
                    <button
                      key={ph}
                      type="button"
                      onClick={() => {
                        setPhaseFilter(isSelectedPhase ? 'All' : ph);
                        setShowAllSquareRows(false);
                      }}
                      className={`text-left rounded-md p-2.5 border transition-colors cursor-pointer ${
                        isSelectedPhase
                          ? PHASE_BADGE[ph]
                          : 'bg-[var(--surface)] border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      <div className="text-[10px] font-bold uppercase tracking-wider">{ph}</div>
                      <div className="font-mono-chess text-base font-bold text-[var(--ink-primary)] mt-0.5">
                        {list.length}{' '}
                        <span className="text-[11px] font-medium text-[var(--ink-muted)]">({pct}%)</span>
                      </div>
                      <div className="font-mono-chess text-[10px] text-[var(--ink-muted)] mt-0.5">
                        {solvedInPh > 0 ? (
                          <span className="text-[var(--success-text)] font-bold">
                            {solvedInPh}/{list.length} solved
                          </span>
                        ) : (
                          <span>avg -{avgWdl(list)}% WDL</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeSquarePuzzles.length === 0 ? (
                <div className="rounded-md bg-[var(--surface)] border border-[var(--border)] p-4 text-center text-xs text-[var(--ink-muted)]">
                  No <strong>{phaseFilter}</strong> blunders landed on{' '}
                  <span className="font-mono-chess">{selectedSquare}</span>.{' '}
                  <button
                    onClick={() => setPhaseFilter('All')}
                    className="text-[var(--accent-text)] font-bold hover:underline cursor-pointer"
                  >
                    Show all phases
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        const targetList =
                          activeSquareUnsolved.length > 0 ? activeSquareUnsolved : activeSquarePuzzles;
                        onStartCustomDrill(
                          `Square ${selectedSquare} · ${phaseFilter}`,
                          targetList,
                          undefined,
                          true,
                          'autopsy'
                        );
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-4 rounded-md pro-btn-primary text-xs cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>
                        {activeSquareUnsolved.length > 0 && activeSquareSolvedCount > 0
                          ? `Continue ${activeSquareUnsolved.length} Unsolved on ${selectedSquare}`
                          : activeSquareUnsolved.length === 0
                            ? `Re-Drill All ${activeSquarePuzzles.length} Cleared on ${selectedSquare}`
                            : `Drill ${activeSquarePuzzles.length} ${phaseFilter === 'All' ? '' : `${phaseFilter} `}${activeSquarePuzzles.length === 1 ? 'Position' : 'Positions'} on ${selectedSquare}`}
                      </span>
                    </button>

                    {activeSquareSolvedCount > 0 && activeSquareUnsolved.length > 0 && (
                      <button
                        onClick={() =>
                          onStartCustomDrill(
                            `Square ${selectedSquare} · ${phaseFilter} (All)`,
                            activeSquarePuzzles,
                            undefined,
                            true,
                            'autopsy'
                          )
                        }
                        className="px-3 py-2 rounded-md pro-btn-outline text-xs shrink-0 cursor-pointer"
                        title="Drill all positions including solved ones"
                      >
                        All {activeSquarePuzzles.length}
                      </button>
                    )}
                  </div>

                  <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                    {visibleRows.map((p) => {
                      const pat = patternsMap.get(p.cluster_id);
                      const chessCom = getChessComAnalysisUrl(p);
                      const isSolved = solvedIds.has(p.id);
                      const ph =
                        p.phase === 'Opening' || p.phase === 'Middlegame' || p.phase === 'Endgame'
                          ? p.phase
                          : 'Middlegame';
                      return (
                        <div
                          key={p.id}
                          className={`flex items-center gap-1.5 rounded-md bg-[var(--surface)] border px-2.5 py-2 transition-colors ${
                            isSolved
                              ? 'border-[var(--success-border)] opacity-85'
                              : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <button
                            onClick={() =>
                              onStartCustomDrill(
                                `Square ${selectedSquare} · ${phaseFilter}`,
                                activeSquarePuzzles,
                                p,
                                true,
                                'autopsy'
                              )
                            }
                            className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isSolved && (
                                  <CheckCircle2
                                    className="w-3.5 h-3.5 text-[var(--success-text)] shrink-0"
                                    aria-label="Solved"
                                  />
                                )}
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${PHASE_BADGE[ph]}`}
                                >
                                  {ph}
                                </span>
                                <span className="font-mono-chess text-xs font-bold">
                                  <span className="text-[var(--accent-text)] line-through mr-1.5">
                                    {p.move_played_san}
                                  </span>
                                  <span className="text-[var(--success-text)]">
                                    {p.best_move_san}
                                  </span>
                                </span>
                                <span className="font-mono-chess text-[10px] text-[var(--ink-muted)]">
                                  Game #{p.game_idx}
                                </span>
                              </div>
                              {pat && (
                                <div className="text-[11px] font-semibold text-[var(--ink-muted)] truncate mt-0.5">
                                  {pat.short_name}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <span className="font-mono-chess text-xs font-bold text-[var(--accent-text)]">
                                -{p.wdl_drop}%
                              </span>
                              <ChevronRight className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                            </div>
                          </button>

                          <a
                            href={chessCom.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Open Game #${p.game_idx} on Chess.com Analysis`}
                            className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] text-[10px] font-bold transition-colors"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Chess.com</span>
                          </a>
                        </div>
                      );
                    })}
                  </div>

                  {activeSquarePuzzles.length > 12 && (
                    <button
                      onClick={() => setShowAllSquareRows((v) => !v)}
                      className="w-full py-1.5 text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                    >
                      {showAllSquareRows
                        ? 'Show fewer'
                        : `Show all ${activeSquarePuzzles.length} positions on ${selectedSquare}`}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Analytics Column */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-lg pro-card p-5 space-y-4">
            <div className="flex items-baseline justify-between pb-3 border-b border-[var(--border)]">
              <div>
                <div className="font-mono-chess text-[10px] font-bold uppercase tracking-widest text-[var(--accent-text)]">
                  PHASE TELEMETRY
                </div>
                <h2 className="text-base font-extrabold text-[var(--ink-primary)] mt-0.5">
                  Error Distribution by Game Phase
                </h2>
              </div>
              <span className="font-note text-sm text-[var(--ink-muted)]">
                ↳ click row to filter
              </span>
            </div>

            {GAME_PHASES.map((ph) => {
              const item = stats.phaseMap[ph];
              const pct = Math.round((item.count / Math.max(1, puzzles.length)) * 100);
              const avg = item.count ? (item.wdl / item.count).toFixed(1) : '0.0';
              const isSelected = phaseFilter === ph;
              return (
                <button
                  key={ph}
                  type="button"
                  onClick={() => setPhaseFilter(isSelected ? 'All' : ph)}
                  className={`w-full text-left p-2.5 -mx-2.5 rounded-md transition-colors cursor-pointer ${
                    isSelected ? 'bg-[var(--surface-hover)]' : 'hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-bold text-[var(--ink-primary)]">
                      {ph}
                      {item.solved > 0 && (
                        <span className="ml-2 font-mono-chess text-[10px] text-[var(--success-text)]">
                          ({item.solved} cleared)
                        </span>
                      )}
                    </span>
                    <span className="font-mono-chess text-[var(--ink-muted)]">
                      {item.count} ({pct}%) · avg -{avg}% WDL
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--border)] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        ph === 'Middlegame'
                          ? 'bg-[#C90739]'
                          : ph === 'Opening'
                            ? 'bg-amber-500'
                            : 'bg-sky-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-lg pro-card p-5">
            <div className="pb-3 mb-3 border-b border-[var(--border)]">
              <div className="font-mono-chess text-[10px] font-bold uppercase tracking-widest text-[var(--accent-text)]">
                PRIORITY RANKING
              </div>
              <h2 className="text-base font-extrabold text-[var(--ink-primary)] mt-0.5">
                Highest Expected Rating-Gain Targets
              </h2>
            </div>

            <div className="divide-y divide-[var(--border)]">
              {patterns.slice(0, 6).map((pat, i) => (
                <button
                  key={pat.cluster_id}
                  onClick={() => onStartBlocked(pat.cluster_id)}
                  className="w-full flex items-center justify-between gap-3 py-3 hover:bg-[var(--surface-subtle)] px-2 -mx-2 rounded text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="font-mono-chess text-xs font-bold text-[var(--ink-muted)] mt-0.5">
                      0{i + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[var(--ink-primary)] truncate">
                        {pat.title}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)] font-mono-chess mt-0.5">
                        {pat.human_fixable_count} fixable · Maia {Math.round(pat.avg_human_fixability * 100)}%
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-chess text-xs font-bold text-[var(--accent-text)] shrink-0">
                    -{pat.avg_wdl_drop}% WDL
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  code,
  label,
  value,
  sub,
  accent,
}: {
  code: string;
  label: string;
  value: string;
  sub: string;
  accent: string;
}) {
  return (
    <div className="rounded-lg pro-card p-4">
      <div className="flex items-center justify-between text-[10px] font-mono-chess font-bold uppercase tracking-wider text-[var(--ink-muted)]">
        <span>{label}</span>
        <span>{code}</span>
      </div>
      <div className={`font-mono-chess text-2xl font-bold mt-1.5 ${accent}`}>{value}</div>
      <div className="text-[11px] font-medium text-[var(--ink-muted)] mt-1">{sub}</div>
    </div>
  );
}
