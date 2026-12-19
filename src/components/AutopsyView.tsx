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
  All: '220, 38, 38',        // Gryffindor crimson
  Opening: '243, 198, 105',  // Lantern gold
  Middlegame: '220, 38, 38', // Crimson
  Endgame: '132, 204, 22',   // Knight moss green
};

const PHASE_BADGE: Record<GamePhase, string> = {
  Opening: 'bg-[#F3C669]/20 text-[#F3C669] border-[#F3C669]/45',
  Middlegame: 'bg-red-600/20 text-red-300 border-red-500/45',
  Endgame: 'bg-lime-500/20 text-lime-300 border-lime-400/45',
};

const PHASE_TAB_ACTIVE: Record<PhaseFilter, string> = {
  All: 'bg-red-600 text-[#FFF7E6]',
  Opening: 'bg-[#F3C669] text-[#121622]',
  Middlegame: 'bg-red-600 text-[#FFF7E6]',
  Endgame: 'bg-lime-400 text-[#121622]',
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
        <KpiCard label="Cleaned Errors Analyzed" value={puzzles.length.toLocaleString()} sub="Across 759 matched games" accent="text-[#FFF7E6]" />
        <KpiCard label="Severe Blunders (>=20% WDL)" value={stats.blunders.toLocaleString()} sub={`${stats.mistakes} major mistakes`} accent="text-red-400" />
        <KpiCard
          label="Human-Fixable (Maia >= 55%)"
          value={puzzles.filter((p) => p.maia_human_spots_best >= 0.55).length.toLocaleString()}
          sub="Highest Elo-per-hour ROI"
          accent="text-lime-400"
        />
        <KpiCard
          label="White vs Black Split"
          value={`${stats.whiteCount} / ${stats.blackCount}`}
          sub={stats.blackCount > stats.whiteCount ? 'Slightly leakier as Black' : 'Slightly leakier as White'}
          accent="text-[#F3C669]"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 rounded-2xl castle-glass-strong p-5 space-y-4">
          <div>
            <h2 className="text-lg font-black text-[#FFF7E6]">8×8 Blunder Destination Heatmap</h2>
            <p className="font-hand text-lg text-[#D8CEBC] mt-0.5 leading-snug">
              Click any square to inspect its Opening / Middlegame / Endgame split and drill or analyze on Chess.com.
            </p>
          </div>

          <div className="grid grid-cols-4 gap-1.5 bg-[#0A0E18]/85 p-1.5 rounded-xl border border-[#F3C669]/25">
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
                  className={`flex flex-col items-center py-1.5 px-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    isActive ? PHASE_TAB_ACTIVE[tab] : 'text-[#D8CEBC] hover:text-white'
                  }`}
                >
                  <span>{tab}</span>
                  <span className={`font-mono-chess text-[10px] ${isActive ? 'opacity-85' : 'text-[#A89F8D]'}`}>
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
                    className={`relative rounded-md flex flex-col items-center justify-center overflow-hidden border transition-all ${
                      totalAll > 0 ? 'cursor-pointer hover:scale-105 hover:z-10' : 'opacity-40 cursor-default'
                    } ${
                      isSelected
                        ? 'ring-2 ring-[#F3C669] border-[#FFF5DD] scale-105 z-10 shadow-lg shadow-[#F3C669]/30'
                        : 'border-[#F3C669]/18 hover:border-[#F3C669]/65'
                    }`}
                    style={{
                      backgroundColor:
                        count === 0
                          ? 'rgba(10, 14, 24, 0.85)'
                          : `rgba(${PHASE_RGB[phaseFilter]}, ${0.15 + intensity * 0.75})`,
                    }}
                  >
                    <span className="font-mono-chess text-[9px] text-[#F6EFE2]/80 leading-none">{sq}</span>
                    <span className="font-mono-chess text-xs font-extrabold text-white mt-0.5 leading-none">
                      {count}
                    </span>

                    {phaseFilter === 'All' && totalAll > 0 && (
                      <div className="absolute inset-x-0 bottom-0 h-[3px] flex">
                        <div className="bg-[#F3C669]" style={{ width: `${opPct}%` }} />
                        <div className="bg-red-500" style={{ width: `${midPct}%` }} />
                        <div className="bg-lime-400" style={{ width: `${endPct}%` }} />
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {phaseFilter === 'All' && (
            <div className="flex items-center justify-center gap-5 font-hand text-base text-[#D8CEBC]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-sm bg-[#F3C669]" /> Opening
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-sm bg-red-500" /> Middlegame
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-sm bg-lime-400" /> Endgame
              </span>
            </div>
          )}

          {selectedSquare && selectedBucket && (
            <div className="mt-2 rounded-xl bg-[#0A0E18]/90 border border-[#F3C669]/45 p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-[#F3C669]/15 border border-[#F3C669]/35 text-[#F3C669]">
                    <Crosshair className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-[#FFF7E6]">
                      Square <span className="font-mono-chess text-[#F3C669]">{selectedSquare}</span>{' '}
                      <span className="font-hand text-base text-[#D8CEBC] font-bold">
                        · {selectedBucket.All.length} total blunders
                      </span>
                    </h3>
                    <p className="font-hand text-base text-[#B8AE9A] leading-none">
                      Tap a phase card to filter, drill in Dojo, or open on Chess.com.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedSquare(null)}
                  className="p-1 rounded-lg text-[#B8AE9A] hover:text-white hover:bg-white/10 cursor-pointer"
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
                      className={`text-left rounded-xl p-2.5 border transition-all cursor-pointer ${
                        isSelectedPhase
                          ? PHASE_BADGE[ph]
                          : 'bg-[#131926]/90 border-[#F3C669]/18 hover:border-[#F3C669]/45 text-[#E5DAC4]'
                      }`}
                    >
                      <div className="text-[11px] font-black uppercase">{ph}</div>
                      <div className="font-mono-chess text-base font-extrabold text-[#FFF7E6] mt-0.5">
                        {list.length}{' '}
                        <span className="text-[11px] font-bold text-[#B8AE9A]">({pct}%)</span>
                      </div>
                      <div className="font-mono-chess text-[10px] text-[#B8AE9A] mt-0.5">
                        avg -{avgWdl(list)}% WDL
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeSquarePuzzles.length === 0 ? (
                <div className="rounded-xl bg-[#131926]/80 border border-[#F3C669]/20 p-4 text-center font-hand text-lg text-[#D8CEBC]">
                  No {phaseFilter} blunders landed on {selectedSquare}.{' '}
                  <button
                    onClick={() => setPhaseFilter('All')}
                    className="text-[#F3C669] hover:underline cursor-pointer"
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
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#E6B34B] to-[#F3C669] hover:brightness-110 text-[#121622] font-black text-xs tracking-wide transition-all cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>
                      DRILL {activeSquarePuzzles.length}{' '}
                      {phaseFilter === 'All' ? '' : `${phaseFilter.toUpperCase()} `}
                      {activeSquarePuzzles.length === 1 ? 'BLUNDER' : 'BLUNDERS'} ON {selectedSquare.toUpperCase()}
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
                          className="flex items-center gap-1.5 rounded-xl bg-[#131926]/90 border border-[#F3C669]/18 hover:border-[#F3C669]/55 px-2.5 py-2 transition-colors"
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
                                  className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded border ${PHASE_BADGE[ph]}`}
                                >
                                  {ph}
                                </span>
                                <span className="font-mono-chess text-xs">
                                  <span className="text-red-400 line-through mr-1.5">
                                    {p.move_played_san}
                                  </span>
                                  <span className="text-lime-400 font-extrabold">
                                    {p.best_move_san}
                                  </span>
                                </span>
                                <span className="font-mono-chess text-[10px] text-[#A89F8D]">
                                  Game #{p.game_idx}
                                </span>
                              </div>
                              {pat && (
                                <div className="font-hand text-base text-[#D8CEBC] truncate leading-tight mt-0.5">
                                  {pat.short_name}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <span className="font-mono-chess text-xs font-extrabold text-red-400">
                                -{p.wdl_drop}%
                              </span>
                              <ChevronRight className="w-3.5 h-3.5 text-[#A89F8D]" />
                            </div>
                          </button>

                          <a
                            href={chessCom.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Open Game #${p.game_idx} on Chess.com Analysis`}
                            className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-lime-500/15 border border-lime-400/35 hover:bg-lime-500/25 text-lime-300 text-[10px] font-extrabold transition-colors"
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
                      className="w-full py-1.5 font-hand text-base text-[#D8CEBC] hover:text-[#F3C669] transition-colors cursor-pointer"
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
          <div className="rounded-2xl castle-glass p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-[#FFF7E6]">Phase Breakdown</h2>
              <span className="font-hand text-base text-[#D8CEBC]">Click a phase to filter heatmap</span>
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
                  className={`w-full text-left p-2.5 -mx-2.5 rounded-xl transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#F3C669]/15' : 'hover:bg-white/5'
                  }`}
                >
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-black text-[#FFF7E6] uppercase tracking-wide">{ph}</span>
                    <span className="font-mono-chess text-[#D8CEBC]">
                      {item.count} errors ({pct}%) · avg -{avg}% WDL
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#0A0E18] border border-white/5 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        ph === 'Middlegame'
                          ? 'bg-gradient-to-r from-red-700 to-red-500'
                          : ph === 'Opening'
                            ? 'bg-gradient-to-r from-[#D99B26] to-[#F3C669]'
                            : 'bg-gradient-to-r from-lime-600 to-lime-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl castle-glass p-5">
            <h2 className="text-lg font-black text-[#FFF7E6] mb-3">Fastest Rating-Gain Targets</h2>
            <div className="space-y-2.5">
              {patterns.slice(0, 6).map((pat) => (
                <button
                  key={pat.cluster_id}
                  onClick={() => onStartBlocked(pat.cluster_id)}
                  className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0A0E18]/80 border border-[#F3C669]/18 hover:border-[#F3C669]/60 text-left transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-black text-[#FFF7E6]">{pat.title}</div>
                    <div className="font-hand text-base text-[#D8CEBC] leading-tight mt-0.5">
                      {pat.human_fixable_count} fixable · Maia {Math.round(pat.avg_human_fixability * 100)}%
                    </div>
                  </div>
                  <span className="font-mono-chess text-xs font-extrabold text-red-400 shrink-0">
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
    <div className="rounded-2xl castle-glass p-4">
      <div className="text-xs font-extrabold text-[#D8CEBC] uppercase tracking-wider">{label}</div>
      <div className={`font-mono-chess text-2xl font-extrabold mt-1 ${accent}`}>{value}</div>
      <div className="font-hand text-base text-[#B8AE9A] mt-0.5 leading-tight">{sub}</div>
    </div>
  );
}
