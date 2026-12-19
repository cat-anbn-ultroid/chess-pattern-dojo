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
    <div className="rounded-2xl castle-glass p-5">
      <div className="flex items-center justify-between mb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-red-600/20 border border-red-500/35 text-red-300">
            <Ghost className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-black text-[#FFF5DD]">
              Ghost Twins — Same Leak in Other Games
            </h3>
            <p className="font-hand text-base text-[#D8CEBC] leading-snug">
              Red = blunder you played · Green = winning move. Tap any twin to drill it or inspect on Chess.com.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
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
    <div className="group rounded-xl bg-[#0D121E]/85 border border-[#F3C669]/20 hover:border-[#F3C669]/65 p-3 transition-all hover:-translate-y-0.5 flex flex-col gap-2">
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
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="font-mono-chess text-[#B8AE9A]">Game #{twin.game_idx}</span>
          <span className="font-mono-chess text-red-400 font-extrabold">-{twin.wdl_drop}% WDL</span>
        </div>
        <div className="mt-1 flex items-center justify-between text-xs font-mono-chess">
          <span>
            <span className="text-red-400 line-through mr-1.5">{twin.move_played_san}</span>
            <span className="text-lime-400 font-extrabold">{twin.best_move_san}</span>
          </span>
          <ArrowUpRight className="w-4 h-4 text-[#A89F8D] group-hover:text-[#F3C669] transition-colors" />
        </div>
      </button>

      <a
        href={chessCom.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 rounded-lg bg-lime-500/15 border border-lime-400/40 hover:bg-lime-500/25 text-lime-300 text-xs font-extrabold transition-colors"
      >
        <ExternalLink className="w-3.5 h-3.5" />
        <span>Analyze on Chess.com</span>
      </a>
    </div>
  );
}
