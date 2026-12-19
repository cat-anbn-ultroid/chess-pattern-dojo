import { useMemo } from 'react';
import type { Key } from '@lichess-org/chessground/types';
import type { DrawShape } from '@lichess-org/chessground/draw';
import { ArrowUpRight, ExternalLink } from 'lucide-react';
import { DojoBoard } from './DojoBoard';
import { getChessComAnalysisUrl } from '../lib/chessCom';
import type { Puzzle } from '../types';

interface GhostTwinsStripProps {
  twins: Puzzle[];
  onSelectTwin: (puzzle: Puzzle) => void;
}

export function GhostTwinsStrip({ twins, onSelectTwin }: GhostTwinsStripProps) {
  if (twins.length === 0) return null;

  return (
    <section className="rounded-lg pro-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3.5 mb-4 border-b border-[var(--border)]">
        <div>
          <div className="font-mono-chess text-[10px] font-bold uppercase tracking-widest text-[var(--accent-text)]">
            FIG. 02 · RECURRING INSTANCES
          </div>
          <h3 className="text-base font-extrabold text-[var(--ink-primary)] mt-0.5">
            Ghost Twins — Identical Error Geometry Across Your Games
          </h3>
        </div>
        <span className="font-note text-base text-[var(--ink-muted)]">
          ↳ red = played · green = optimal
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {twins.map((twin, i) => (
          <GhostTwinCard key={twin.id} index={i + 1} twin={twin} onClick={() => onSelectTwin(twin)} />
        ))}
      </div>
    </section>
  );
}

function GhostTwinCard({
  index,
  twin,
  onClick,
}: {
  index: number;
  twin: Puzzle;
  onClick: () => void;
}) {
  const chessCom = getChessComAnalysisUrl(twin);

  const shapes: DrawShape[] = useMemo(() => {
    const out: DrawShape[] = [];
    if (twin.move_played_uci.length >= 4) {
      out.push({
        orig: twin.move_played_uci.slice(0, 2) as Key,
        dest: twin.move_played_uci.slice(2, 4) as Key,
        brush: 'red',
      });
    }
    if (twin.best_move_uci.length >= 4) {
      out.push({
        orig: twin.best_move_uci.slice(0, 2) as Key,
        dest: twin.best_move_uci.slice(2, 4) as Key,
        brush: 'green',
      });
    }
    return out;
  }, [twin]);

  return (
    <div className="group rounded-md pro-panel p-3 flex flex-col gap-2.5 hover:border-[var(--border-strong)] transition-colors">
      <button onClick={onClick} className="text-left w-full cursor-pointer">
        <div className="pointer-events-none mb-2.5">
          <DojoBoard
            fen={twin.fen}
            orientation={twin.my_color}
            interactive={false}
            showEvalBar={false}
            shapes={shapes}
            spotlightActive={true}
            spotlightSquares={twin.spotlight_squares}
          />
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono-chess font-semibold text-[var(--ink-muted)]">
            0{index} · Game #{twin.game_idx}
          </span>
          <span className="font-mono-chess font-bold text-[var(--accent-text)]">
            -{twin.wdl_drop}% WDL
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between text-xs font-mono-chess">
          <span>
            <span className="text-[var(--accent-text)] line-through mr-1.5">{twin.move_played_san}</span>
            <span className="text-[var(--success-text)] font-bold">{twin.best_move_san}</span>
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)] transition-colors" />
        </div>
      </button>

      <a
        href={chessCom.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 rounded text-[11px] font-bold border border-[var(--border)] hover:border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
      >
        <ExternalLink className="w-3 h-3" />
        <span>Analyze on Chess.com</span>
      </a>
    </div>
  );
}
