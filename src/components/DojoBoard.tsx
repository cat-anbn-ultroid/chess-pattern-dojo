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

export function formatEvalScore(ev?: EngineEval | null): string {
  if (!ev) return '0.0';
  if (ev.mate !== null) {
    if (ev.mate === 0) return '#';
    return `${ev.mate > 0 ? '+' : '-'}M${Math.abs(ev.mate)}`;
  }
  if (ev.cp === null) return '0.0';
  const score = (ev.cp / 100).toFixed(1);
  return ev.cp > 0 ? `+${score}` : score;
}

function evalToWhitePct(ev?: EngineEval | null): { whitePct: number; label: string; whiteWinning: boolean } {
  if (!ev) return { whitePct: 50, label: '0.0', whiteWinning: true };
  if (ev.mate !== null) {
    const whiteWins = ev.mate > 0;
    return {
      whitePct: whiteWins ? 98 : 2,
      label: ev.mate === 0 ? '#' : `M${Math.abs(ev.mate)}`,
      whiteWinning: whiteWins,
    };
  }
  if (ev.cp === null) return { whitePct: 50, label: '0.0', whiteWinning: true };
  const clamped = Math.max(-1000, Math.min(1000, ev.cp));
  const whitePct = 50 + 47 * (2 / (1 + Math.exp(-0.004 * clamped)) - 1);
  const absScore = Math.abs(ev.cp / 100).toFixed(1);
  return {
    whitePct,
    label: ev.cp === 0 ? '0.0' : absScore,
    whiteWinning: ev.cp >= 0,
  };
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
  // White is ALWAYS light (#f4f6f8), Black is ALWAYS dark (#1b212d).
  // Bottom half corresponds to `orientation` (your side).
  const bottomPct = orientation === 'white' ? evalInfo.whitePct : 100 - evalInfo.whitePct;
  const topBg = orientation === 'white' ? '#1b212d' : '#f4f6f8';
  const bottomBg = orientation === 'white' ? '#f4f6f8' : '#1b212d';
  const labelAtBottom =
    (orientation === 'white' && evalInfo.whiteWinning) ||
    (orientation === 'black' && !evalInfo.whiteWinning);
  const labelColor = labelAtBottom
    ? orientation === 'white'
      ? '#0f172a'
      : '#f8fafc'
    : orientation === 'white'
      ? '#f8fafc'
      : '#0f172a';

  return (
    <div className="flex items-stretch gap-2 w-full max-w-[560px] mx-auto select-none">
      {showEvalBar && (
        <div
          className="relative w-7 shrink-0 rounded overflow-hidden border border-[var(--border-strong)] flex flex-col justify-end"
          style={{ backgroundColor: topBg }}
          title={
            engineEval
              ? `Stockfish depth ${engineEval.depth}: ${formatEvalScore(engineEval)}`
              : 'Stockfish engine evaluating...'
          }
        >
          <div
            className="w-full transition-all duration-500 ease-out"
            style={{
              height: `${bottomPct}%`,
              backgroundColor: bottomBg,
            }}
          />
          {/* Midpoint 0.00 reference tick */}
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] bg-[#C90739]/55" />
          <div
            className={`absolute inset-x-0 ${labelAtBottom ? 'bottom-1' : 'top-1'} text-center font-mono-chess text-[9px] font-bold tracking-tighter pointer-events-none leading-none`}
            style={{ color: labelColor }}
          >
            {evalInfo.label}
          </div>
        </div>
      )}

      <div className="relative flex-1 aspect-square rounded-md overflow-hidden border border-[var(--border-strong)] shadow-sm dojo-board-wrap">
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
                      ? 'ring-2 ring-inset ring-[#C90739] bg-[#C90739]/[0.08] transition-all duration-300'
                      : 'bg-[#0b0d11]/68 transition-all duration-300'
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
