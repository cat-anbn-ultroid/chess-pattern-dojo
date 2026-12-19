import { useMemo, useState } from 'react';
import { Play, X, ChevronRight, Crosshair, ExternalLink } from 'lucide-react';
import { getChessComAnalysisUrl } from '../lib/chessCom';
import type { PatternArchetype, Puzzle } from '../types';

type GamePhase = 'Opening' | 'Middlegame' | 'Endgame';
type PhaseFilter = 'All' | GamePhase;

interface AutopsyViewProps {
  patterns: PatternArchetype[];
  puzzles: Puzzle[];
  onStartBlocked: (clusterId: number) => void;
  onStartCustomDrill: (label: string, filteredPuzzles: Puzzle[], startPuzzle?: Puzzle) => void;
}

interface SquareBucket {
  All: Puzzle[];
  Opening: Puzzle[];
  Middlegame: Puzzle[];
  Endgame: Puzzle[];
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const GAME_PHASES: readonly GamePhase[] = ['Opening', 'Middlegame', 'Endgame'];
const PHASE_TABS: readonly PhaseFilter[] = ['All', 'Opening', 'Middlegame', 'Endgame'];

const PHASE_RGB: Record<PhaseFilter, string> = {
  All: '244, 63, 94',
  Opening: '245, 158, 11',
  Middlegame: '244, 63, 94',
  Endgame: '56, 189, 248',
};

const PHASE_BADGE: Record<GamePhase, string> = {
  Opening: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Middlegame: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  Endgame: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
};

const PHASE_TAB_ACTIVE: Record<PhaseFilter, string> = {
  All: 'bg-rose-500 text-slate-950',
  Opening: 'bg-amber-400 text-slate-950',
  Middlegame: 'bg-rose-500 text-slate-950',
  Endgame: 'bg-sky-400 text-slate-950',
};

function avgWdl(list: Puzzle[]): string {
  if (list.length === 0) return '0.0';
  const sum = list.reduce((acc, p) => acc + p.wdl_drop, 0);
  return (sum / list.length).toFixed(1);
}

export function AutopsyView({
  patterns,
  puzzles,
  onStartBlocked,
  onStartCustomDrill,
}: AutopsyViewProps) {
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('All');
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [showAllSquareRows, setShowAllSquareRows] = useState(false);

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
    const phaseMap: Record<GamePhase, { count: number; wdl: number }> = {
      Opening: { count: 0, wdl: 0 },
      Middlegame: { count: 0, wdl: 0 },
      Endgame: { count: 0, wdl: 0 },
    };
    let whiteCount = 0;
    let blackCount = 0;
    let blunders = 0;
    let mistakes = 0;

    for (const p of puzzles) {
      if (p.phase === 'Opening' || p.phase === 'Middlegame' || p.phase === 'Endgame') {
        phaseMap[p.phase].count += 1;
        phaseMap[p.phase].wdl += p.wdl_drop;
      }
      if (p.my_color === 'white') whiteCount += 1;
      else blackCount += 1;
      if (p.severity === 'blunder') blunders += 1;
      else mistakes += 1;
    }
    return { phaseMap, whiteCount, blackCount, blunders, mistakes };
  }, [puzzles]);

  const selectedBucket = selectedSquare ? squareIndex[selectedSquare] : null;
  const activeSquarePuzzles = selectedBucket ? selectedBucket[phaseFilter] : [];
  const visibleRows = showAllSquareRows ? activeSquarePuzzles : activeSquarePuzzles.slice(0, 12);

  const handleSquareClick = (sq: string) => {
    setShowAllSquareRows(false);
    setSelectedSquare((prev) => (prev === sq ? null : sq));
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Cleaned Errors Analyzed" value={puzzles.length.toLocaleString()} sub="Across 761 games" accent="text-white" />
        <KpiCard label="Severe Blunders (>=20% WDL)" value={stats.blunders.toLocaleString()} sub={`${stats.mistakes} major mistakes`} accent="text-rose-400" />
        <KpiCard
          label="Human-Fixable (Maia >= 55%)"
          value={puzzles.filter((p) => p.maia_human_spots_best >= 0.55).length.toLocaleString()}
          sub="Highest Elo-per-hour ROI"
          accent="text-emerald-400"
        />
        <KpiCard
          label="White vs Black Split"
          value={`${stats.whiteCount} / ${stats.blackCount}`}
          sub={stats.blackCount > stats.whiteCount ? 'Slightly leakier as Black' : 'Slightly leakier as White'}
          accent="text-sky-400"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 rounded-xl bg-[#131824] border border-slate-800/90 p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">8×8 Blunder Destination Heatmap</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Click any square to inspect its Opening / Middlegame / Endgame split and drill or analyze on Chess.com.
            </p>
          </div>

          <div className="grid grid-cols-4 gap-1.5 bg-[#0D111A] p-1 rounded-xl border border-slate-800/80">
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
                  className={`flex flex-col items-center py-1.5 px-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    isActive ? PHASE_TAB_ACTIVE[tab] : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span>{tab}</span>
                  <span className={`font-mono-chess text-[10px] ${isActive ? 'opacity-80' : 'text-slate-500'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-8 gap-1 aspect-square max-w-[430px] mx-auto">
            {RANKS.map((r) =>
              FILES.map((f) => {
                const sq = `${f}${r}`;
                const bucket = squareIndex[sq];
                const count = bucket ? bucket[phaseFilter].length : 0;
                const totalAll = bucket ? bucket.All.length : 0;
                const intensity = count / maxHeat;
                const isSelected = selectedSquare === sq;

                const opPct = totalAll ? (bucket.Opening.length / totalAll) * 100 : 0;
                const midPct = totalAll ? (bucket.Middlegame.length / totalAll) * 100 : 0;
                const endPct = totalAll ? (bucket.Endgame.length / totalAll) * 100 : 0;

                return (
                  <button
                    key={sq}
                    type="button"
                    disabled={totalAll === 0}
                    onClick={() => handleSquareClick(sq)}
                    title={
                      bucket
                        ? `${sq}: ${count} ${phaseFilter === 'All' ? 'total' : phaseFilter} blunders (Opening ${bucket.Opening.length} · Mid ${bucket.Middlegame.length} · End ${bucket.Endgame.length})`
                        : `${sq}: 0 blunders`
                    }
                    className={`relative rounded flex flex-col items-center justify-center overflow-hidden border transition-all ${
                      totalAll > 0 ? 'cursor-pointer hover:scale-105 hover:z-10' : 'opacity-40 cursor-default'
                    } ${
                      isSelected
                        ? 'ring-2 ring-emerald-400 border-emerald-300 scale-105 z-10 shadow-lg shadow-emerald-500/20'
                        : 'border-slate-800/70 hover:border-slate-400/70'
                    }`}
                    style={{
                      backgroundColor:
                        count === 0
                          ? '#0D111A'
                          : `rgba(${PHASE_RGB[phaseFilter]}, ${0.12 + intensity * 0.78})`,
                    }}
                  >
                    <span className="font-mono-chess text-[9px] text-slate-300/75 leading-none">{sq}</span>
                    <span className="font-mono-chess text-xs font-bold text-white mt-0.5 leading-none">
                      {count}
                    </span>

                    {phaseFilter === 'All' && totalAll > 0 && (
                      <div className="absolute inset-x-0 bottom-0 h-[3px] flex">
                        <div className="bg-amber-400" style={{ width: `${opPct}%` }} />
                        <div className="bg-rose-400" style={{ width: `${midPct}%` }} />
                        <div className="bg-sky-400" style={{ width: `${endPct}%` }} />
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {phaseFilter === 'All' && (
            <div className="flex items-center justify-center gap-4 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-sm bg-amber-400" /> Opening
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-sm bg-rose-400" /> Middlegame
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-sm bg-sky-400" /> Endgame
              </span>
            </div>
          )}

          {selectedSquare && selectedBucket && (
            <div className="mt-2 rounded-xl bg-[#0D111A] border border-emerald-500/40 p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400">
                    <Crosshair className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Square <span className="font-mono-chess text-emerald-400">{selectedSquare}</span>{' '}
                      <span className="text-slate-400 font-normal">
                        · {selectedBucket.All.length} total blunders
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Click a phase card below to filter, drill in Dojo, or open in Chess.com.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedSquare(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  title="Close square panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {GAME_PHASES.map((ph) => {
                  const list = selectedBucket[ph];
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
                      className={`text-left rounded-lg p-2.5 border transition-all cursor-pointer ${
                        isSelectedPhase
                          ? PHASE_BADGE[ph]
                          : 'bg-[#131824] border-slate-800 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <div className="text-[11px] font-semibold">{ph}</div>
                      <div className="font-mono-chess text-base font-bold text-white mt-0.5">
                        {list.length}{' '}
                        <span className="text-[11px] font-normal text-slate-400">({pct}%)</span>
                      </div>
                      <div className="font-mono-chess text-[10px] text-slate-400 mt-0.5">
                        avg -{avgWdl(list)}% WDL
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeSquarePuzzles.length === 0 ? (
                <div className="rounded-lg bg-[#131824] border border-slate-800 p-4 text-center text-xs text-slate-400">
                  No <strong className="text-slate-200">{phaseFilter}</strong> blunders landed on{' '}
                  <span className="font-mono-chess text-slate-200">{selectedSquare}</span>.{' '}
                  <button
                    onClick={() => setPhaseFilter('All')}
                    className="text-emerald-400 hover:underline cursor-pointer"
                  >
                    Show all phases
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <button
                    onClick={() =>
                      onStartCustomDrill(
                        `Square ${selectedSquare} · ${phaseFilter}`,
                        activeSquarePuzzles
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>
                      Drill {activeSquarePuzzles.length}{' '}
                      {phaseFilter === 'All' ? '' : `${phaseFilter} `}
                      {activeSquarePuzzles.length === 1 ? 'Blunder' : 'Blunders'} on {selectedSquare}
                    </span>
                  </button>

                  <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                    {visibleRows.map((p) => {
                      const pat = patternsMap.get(p.cluster_id);
                      const chessCom = getChessComAnalysisUrl(p);
                      const ph =
                        p.phase === 'Opening' || p.phase === 'Middlegame' || p.phase === 'Endgame'
                          ? p.phase
                          : 'Middlegame';
                      return (
                        <div
                          key={p.id}
                          className="flex items-center gap-1.5 rounded-lg bg-[#131824] border border-slate-800/80 hover:border-emerald-500/40 px-2.5 py-2 transition-colors"
                        >
                          <button
                            onClick={() =>
                              onStartCustomDrill(
                                `Square ${selectedSquare} · ${phaseFilter}`,
                                activeSquarePuzzles,
                                p
                              )
                            }
                            className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${PHASE_BADGE[ph]}`}
                                >
                                  {ph}
                                </span>
                                <span className="font-mono-chess text-xs">
                                  <span className="text-rose-400 line-through mr-1.5">
                                    {p.move_played_san}
                                  </span>
                                  <span className="text-emerald-400 font-semibold">
                                    {p.best_move_san}
                                  </span>
                                </span>
                                <span className="font-mono-chess text-[10px] text-slate-500">
                                  Game #{p.game_idx}
                                </span>
                              </div>
                              {pat && (
                                <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                  {pat.short_name}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <span className="font-mono-chess text-xs font-semibold text-rose-400">
                                -{p.wdl_drop}%
                              </span>
                              <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                            </div>
                          </button>

                          <a
                            href={chessCom.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={
                              chessCom.isFullGame
                                ? `Open Game #${p.game_idx} on Chess.com Analysis`
                                : `Open position on Chess.com Analysis`
                            }
                            className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#81B64C]/12 border border-[#81B64C]/30 hover:bg-[#81B64C]/25 text-[#A7DB6F] text-[10px] font-semibold transition-colors"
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
                      className="w-full py-1.5 text-[11px] text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer"
                    >
                      {showAllSquareRows
                        ? 'Show fewer'
                        : `Show all ${activeSquarePuzzles.length} blunders on ${selectedSquare}`}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-xl bg-[#131824] border border-slate-800/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Phase Breakdown</h2>
              <span className="text-[11px] text-slate-500">Click a phase to filter heatmap</span>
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
                  className={`w-full text-left p-2.5 -mx-2.5 rounded-lg transition-colors cursor-pointer ${
                    isSelected ? 'bg-slate-800/70' : 'hover:bg-slate-800/35'
                  }`}
                >
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-200">{ph}</span>
                    <span className="font-mono-chess text-slate-400">
                      {item.count} errors ({pct}%) · avg -{avg}% WDL
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        ph === 'Middlegame'
                          ? 'bg-rose-500'
                          : ph === 'Opening'
                            ? 'bg-amber-400'
                            : 'bg-sky-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl bg-[#131824] border border-slate-800/90 p-5">
            <h2 className="text-base font-semibold text-white mb-3">Fastest Rating-Gain Targets</h2>
            <div className="space-y-2.5">
              {patterns.slice(0, 6).map((pat) => (
                <button
                  key={pat.cluster_id}
                  onClick={() => onStartBlocked(pat.cluster_id)}
                  className="w-full flex items-center justify-between gap-3 p-3 rounded-lg bg-[#0D111A] border border-slate-800/80 hover:border-emerald-500/50 text-left transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-100">{pat.title}</div>
                    <div className="text-[11px] text-slate-400 font-mono-chess mt-0.5">
                      {pat.human_fixable_count} fixable · Maia {Math.round(pat.avg_human_fixability * 100)}%
                    </div>
                  </div>
                  <span className="font-mono-chess text-xs font-bold text-rose-400 shrink-0">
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
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  accent: string;
}) {
  return (
    <div className="rounded-xl bg-[#131824] border border-slate-800/90 p-4">
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`font-mono-chess text-2xl font-bold mt-1 ${accent}`}>{value}</div>
      <div className="text-[11px] text-slate-500 mt-1">{sub}</div>
    </div>
  );
}