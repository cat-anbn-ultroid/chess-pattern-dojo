import { useEffect, useMemo, useRef } from 'react';
import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import type { Key } from '@lichess-org/chessground/types';
import type { DrawShape } from '@lichess-org/chessground/draw';
import '@lichess-org/chessground/assets/chessground.base.css';
import '@lichess-org/chessground/assets/chessground.brown.css';
import '@lichess-org/chessground/assets/chessground.cburnett.css';
import type { EngineEval } from '../types';

interface DojoBoardProps {
  fen: string;
  orientation: 'white' | 'black';
  dests?: Map<Key, Key[]>;
  turnColor?: 'white' | 'black';
  lastMove?: [Key, Key];
  shapes?: DrawShape[];
  spotlightActive?: boolean;
  spotlightSquares?: string[];
  interactive?: boolean;
  showEvalBar?: boolean;
  engineEval?: EngineEval | null;
  onUserMove?: (orig: Key, dest: Key) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function evalToWhitePct(ev?: EngineEval | null): { pct: number; label: string } {
  if (!ev) return { pct: 50, label: '0.0' };
  if (ev.mate !== null) {
    return {
      pct: ev.mate > 0 ? 98 : 2,
      label: `M${Math.abs(ev.mate)}`,
    };
  }
  if (ev.cp === null) return { pct: 50, label: '0.0' };
  const clamped = Math.max(-1000, Math.min(1000, ev.cp));
  const pct = 50 + 48 * (2 / (1 + Math.exp(-0.004 * clamped)) - 1);
  const score = (ev.cp / 100).toFixed(1);
  return { pct, label: ev.cp > 0 ? `+${score}` : score };
}

export function DojoBoard({
  fen,
  orientation,
  dests,
  turnColor,
  lastMove,
  shapes = [],
  spotlightActive = false,
  spotlightSquares = [],
  interactive = true,
  showEvalBar = true,
  engineEval,
  onUserMove,
}: DojoBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<Api | null>(null);
  const onMoveRef = useRef(onUserMove);
  onMoveRef.current = onUserMove;

  // Only Ghost Twin mini-boards (no move handler) should ever be viewOnly
  const isStaticBoard = !onUserMove;

  useEffect(() => {
    if (!boardRef.current) return;
    const config: Config = {
      fen,
      orientation,
      coordinates: true,
      animation: { enabled: true, duration: 180 },
      highlight: { lastMove: true, check: true },
      drawable: {
        enabled: true,
        visible: true,
        autoShapes: shapes,
      },
      draggable: {
        enabled: !isStaticBoard && interactive,
      },
      selectable: {
        enabled: !isStaticBoard && interactive,
      },
      movable: {
        free: false,
        color: !isStaticBoard && interactive ? turnColor : undefined,
        dests: !isStaticBoard && interactive ? dests : new Map(),
        showDests: true,
        events: {
          after: (orig, dest) => {
            onMoveRef.current?.(orig, dest);
          },
        },
      },
      viewOnly: isStaticBoard,
    };

    const api = Chessground(boardRef.current, config);
    apiRef.current = api;

    return () => {
      api.destroy();
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!apiRef.current) return;
    const canMove = !isStaticBoard && interactive;
    apiRef.current.set({
      fen,
      orientation,
      turnColor,
      lastMove,
      selected: undefined,
      draggable: {
        enabled: canMove,
      },
      selectable: {
        enabled: canMove,
      },
      movable: {
        free: false,
        color: canMove ? turnColor : undefined,
        dests: canMove ? dests : new Map(),
        showDests: true,
      },
      drawable: {
        autoShapes: shapes,
      },
    });
  }, [fen, orientation, dests, turnColor, lastMove, shapes, interactive, isStaticBoard]);

  const spotlightSet = useMemo(() => new Set(spotlightSquares), [spotlightSquares]);
  const gridSquares = useMemo(() => {
    const files = orientation === 'white' ? FILES : [...FILES].reverse();
    const ranks = orientation === 'white' ? RANKS : [...RANKS].reverse();
    const list: string[] = [];
    for (const r of ranks) {
      for (const f of files) {
        list.push(`${f}${r}`);
      }
    }
    return list;
  }, [orientation]);

  const evalInfo = evalToWhitePct(engineEval);
  const bottomPct = orientation === 'white' ? evalInfo.pct : 100 - evalInfo.pct;

  return (
    <div className="flex items-stretch gap-2.5 w-full max-w-[560px] mx-auto select-none">
      {showEvalBar && (
        <div
          className="relative w-6 shrink-0 rounded-md overflow-hidden bg-[#141A29]/90 border border-[#F3C669]/30 flex flex-col justify-end shadow-lg"
          title={engineEval ? `Stockfish depth ${engineEval.depth}: ${evalInfo.label}` : 'Eval bar'}
        >
          <div
            className="w-full transition-all duration-500 ease-out"
            style={{
              height: `${bottomPct}%`,
              backgroundColor: orientation === 'white' ? '#F3E8D0' : '#0E121D',
            }}
          />
          <div
            className="absolute inset-x-0 top-1 text-center font-mono-chess text-[9px] font-extrabold tracking-tighter pointer-events-none"
            style={{ color: bottomPct > 85 ? '#0E121D' : '#F3C669' }}
          >
            {evalInfo.label}
          </div>
        </div>
      )}

      <div className="relative flex-1 aspect-square rounded-xl overflow-hidden shadow-2xl shadow-black/75 ring-2 ring-[#F3C669]/35 dojo-board-wrap">
        <div ref={boardRef} className="w-full h-full" />

        {spotlightActive && spotlightSet.size > 0 && (
          <div className="pointer-events-none absolute inset-0 z-20 grid grid-cols-8 grid-rows-8 transition-opacity duration-300">
            {gridSquares.map((sq) => {
              const isLit = spotlightSet.has(sq);
              return (
                <div
                  key={sq}
                  className={
                    isLit
                      ? 'ring-2 ring-inset ring-[#F3C669]/85 bg-[#F3C669]/[0.08] transition-all duration-300'
                      : 'bg-[#080B13]/72 backdrop-blur-[0.5px] transition-all duration-300'
                  }
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
