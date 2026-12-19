import { Flame, Brain, Target, Play, Shuffle, CheckCircle2 } from 'lucide-react';
import type { PatternArchetype, Puzzle, ReviewRecord } from '../types';
import { computeClusterMastery } from '../lib/fsrsStore';

interface ArchetypeGridProps {
  patterns: PatternArchetype[];
  puzzles: Puzzle[];
  reviews: Record<string, ReviewRecord>;
  onStartBlocked: (clusterId: number) => void;
  onStartBlindFsrs: () => void;
}

export function ArchetypeGrid({
  patterns,
  puzzles,
  reviews,
  onStartBlocked,
  onStartBlindFsrs,
}: ArchetypeGridProps) {
  const totalHumanFixable = puzzles.filter((p) => p.maia_human_spots_best >= 0.55).length;
  const totalReviewed = Object.keys(reviews).length;
  const totalDue = Object.values(reviews).filter((r) => new Date(r.due).getTime() <= Date.now()).length;
  const maxLeak = Math.max(1, ...patterns.map((p) => p.elo_leak_score));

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
            <div className="grid grid-cols-2 gap-3 px-4 py-3 rounded-xl bg-[#0B0E14]/70 border border-slate-800/80 text-center">
              <div>
                <div className="font-mono-chess text-lg font-bold text-amber-400">{totalDue}</div>
                <div className="text-[11px] text-slate-400 uppercase tracking-wider">Due Today</div>
              </div>
              <div>
                <div className="font-mono-chess text-lg font-bold text-emerald-400">{totalReviewed}</div>
                <div className="text-[11px] text-slate-400 uppercase tracking-wider">Drilled</div>
              </div>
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
