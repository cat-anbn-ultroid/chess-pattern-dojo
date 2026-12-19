import { useMemo } from 'react';
import type { PatternArchetype, Puzzle } from '../types';

interface AutopsyViewProps {
  patterns: PatternArchetype[];
  puzzles: Puzzle[];
  onStartBlocked: (clusterId: number) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export function AutopsyView({ patterns, puzzles, onStartBlocked }: AutopsyViewProps) {
  // 8x8 Blunder Destination Square Heatmap (where you land when blundering OR where you get punished)
  const heatmap = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of puzzles) {
      const sq = p.move_played_uci.slice(2, 4);
      if (sq.length === 2) counts[sq] = (counts[sq] || 0) + 1;
    }
    const maxVal = Math.max(1, ...Object.values(counts));
    return { counts, maxVal };
  }, [puzzles]);

  const stats = useMemo(() => {
    const phaseMap: Record<string, { count: number; wdl: number }> = {
      Opening: { count: 0, wdl: 0 },
      Middlegame: { count: 0, wdl: 0 },
      Endgame: { count: 0, wdl: 0 },
    };
    let whiteCount = 0;
    let blackCount = 0;
    let blunders = 0;
    let mistakes = 0;

    for (const p of puzzles) {
      if (phaseMap[p.phase]) {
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

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 8x8 Blunder Square Heatmap */}
        <div className="lg:col-span-6 rounded-xl bg-[#131824] border border-slate-800/90 p-5">
          <h2 className="text-base font-semibold text-white">8×8 Blunder Destination Heatmap</h2>
          <p className="text-xs text-slate-400 mt-1 mb-4">
            Hotter squares mark where your blundering pieces land most often across all 850 games.
          </p>

          <div className="grid grid-cols-8 gap-1 aspect-square max-w-[400px] mx-auto">
            {RANKS.map((r) =>
              FILES.map((f) => {
                const sq = `${f}${r}`;
                const c = heatmap.counts[sq] || 0;
                const intensity = c / heatmap.maxVal;
                return (
                  <div
                    key={sq}
                    title={`${sq}: ${c} blunders landed here`}
                    className="relative rounded flex flex-col items-center justify-center border border-slate-800/70 transition-transform hover:scale-105"
                    style={{
                      backgroundColor:
                        c === 0
                          ? '#0D111A'
                          : `rgba(244, 63, 94, ${0.12 + intensity * 0.78})`,
                    }}
                  >
                    <span className="font-mono-chess text-[9px] text-slate-300/70">{sq}</span>
                    <span className="font-mono-chess text-xs font-bold text-white">{c}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Phase Breakdown + Top Leak Table */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-xl bg-[#131824] border border-slate-800/90 p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">Phase Breakdown</h2>
            {(['Opening', 'Middlegame', 'Endgame'] as const).map((ph) => {
              const item = stats.phaseMap[ph];
              const pct = Math.round((item.count / Math.max(1, puzzles.length)) * 100);
              const avgWdl = item.count ? (item.wdl / item.count).toFixed(1) : '0.0';
              return (
                <div key={ph}>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-200">{ph}</span>
                    <span className="font-mono-chess text-slate-400">
                      {item.count} errors ({pct}%) · avg -{avgWdl}% WDL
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
                </div>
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
