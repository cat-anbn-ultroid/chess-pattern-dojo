import { useMemo } from 'react';
import type { Key } from '@lichess-org/chessground/types';
import type { DrawShape } from '@lichess-org/chessground/draw';
import { Ghost, ArrowUpRight, ExternalLink } from 'lucide-react';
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
    <div className="rounded-xl bg-[#131824] border border-slate-800/80 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-rose-500/15 text-rose-400">
            <Ghost className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Ghost Twins — Same Leak in Other Games</h3>
            <p className="text-xs text-slate-400">
              Red = blunder you played · Green = winning move. Click any twin to drill it or open on Chess.com.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {twins.map((twin) => (
          <GhostTwinCard key={twin.id} twin={twin} onClick={() => onSelectTwin(twin)} />
        ))}
      </div>
    </div>
  );
}

function GhostTwinCard({ twin, onClick }: { twin: Puzzle; onClick: () => void }) {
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
    <div className="group rounded-lg bg-[#0D111A] border border-slate-800 hover:border-emerald-500/60 p-2.5 transition-all hover:-translate-y-0.5 flex flex-col gap-2">
      <button onClick={onClick} className="text-left w-full cursor-pointer">
        <div className="pointer-events-none mb-2">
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
          <span className="font-mono-chess text-slate-400">Game #{twin.game_idx}</span>
          <span className="font-mono-chess text-rose-400 font-semibold">-{twin.wdl_drop}% WDL</span>
        </div>
        <div className="mt-1 flex items-center justify-between text-xs font-mono-chess">
          <span>
            <span className="text-rose-400 line-through mr-1.5">{twin.move_played_san}</span>
            <span className="text-emerald-400 font-semibold">{twin.best_move_san}</span>
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-emerald-400 transition-colors" />
        </div>
      </button>

      <a
        href={chessCom.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 rounded-md bg-[#81B64C]/12 border border-[#81B64C]/30 hover:bg-[#81B64C]/25 text-[#A7DB6F] text-[11px] font-semibold transition-colors"
      >
        <ExternalLink className="w-3 h-3" />
        <span>Analyze on Chess.com</span>
      </a>
    </div>
  );
}