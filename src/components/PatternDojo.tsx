import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Key } from '@lichess-org/chessground/types';
import type { DrawShape } from '@lichess-org/chessground/draw';
import {
  Sparkles,
  Lightbulb,
  Eye,
  EyeOff,
  RotateCcw,
  ChevronRight,
  Volume2,
  VolumeX,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Clock,
  Cpu,
  Play,
  ArrowLeft,
  ExternalLink,
} from 'lucide-react';
import { DojoBoard } from './DojoBoard';
import { GhostTwinsStrip } from './GhostTwinsStrip';
import { sfx, setSoundMuted } from '../lib/sound';
import { stockfishEngine } from '../lib/stockfish';
import { fetchGroundedCoachExplanation } from '../lib/aiCoach';
import { getChessComAnalysisUrl } from '../lib/chessCom';
import { previewIntervals, schedulePuzzleReview, type FsrsGrade } from '../lib/fsrsStore';
import type { AIConfig, DojoMode, EngineEval, PatternArchetype, Puzzle, ReviewRecord } from '../types';

interface PatternDojoProps {
  mode: DojoMode;
  queue: Puzzle[];
  allPuzzlesMap: Map<string, Puzzle>;
  patternsMap: Map<number, PatternArchetype>;
  reviews: Record<string, ReviewRecord>;
  aiConfig: AIConfig;
  humanFixableOnly: boolean;
  customQueueLabel?: string | null;
  onToggleHumanFixable: () => void;
  onRecordReview: (record: ReviewRecord) => void;
  onJumpToPuzzle: (puzzle: Puzzle) => void;
  onBackToDashboard: () => void;
}

type AttemptStatus = 'solving' | 'wrong' | 'solved';

function getLegalDests(fen: string): Map<Key, Key[]> {
  const chess = new Chess(fen);
  const dests = new Map<Key, Key[]>();
  const moves = chess.moves({ verbose: true });
  for (const m of moves) {
    const orig = m.from as Key;
    const arr = dests.get(orig) || [];
    arr.push(m.to as Key);
    dests.set(orig, arr);
  }
  return dests;
}

export function PatternDojo({
  mode,
  queue,
  allPuzzlesMap,
  patternsMap,
  reviews,
  aiConfig,
  humanFixableOnly,
  customQueueLabel,
  onToggleHumanFixable,
  onRecordReview,
  onJumpToPuzzle,
  onBackToDashboard,
}: PatternDojoProps) {
  const [idx, setIdx] = useState(0);
  const [displayFen, setDisplayFen] = useState('');
  const [lastMove, setLastMove] = useState<[Key, Key] | undefined>(undefined);
  const [status, setStatus] = useState<AttemptStatus>('solving');
  const [hintTier, setHintTier] = useState<0 | 1 | 2 | 3>(0);
  const [spotlightOn, setSpotlightOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [streak, setStreak] = useState(0);
  const [hadWrongAttempt, setHadWrongAttempt] = useState(false);
  const [wrongMessage, setWrongMessage] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [engineEval, setEngineEval] = useState<EngineEval | null>(null);
  const [coachText, setCoachText] = useState<string>('');
  const [coachMeta, setCoachMeta] = useState<string>('');
  const [coachLoading, setCoachLoading] = useState(false);
  const [showingBlunderDemo, setShowingBlunderDemo] = useState(false);

  const startMsRef = useRef<number>(Date.now());
  const puzzle = queue[idx] || queue[0];
  const pattern = puzzle ? patternsMap.get(puzzle.cluster_id) : undefined;

  useEffect(() => {
    setIdx(0);
  }, [queue]);

  useEffect(() => {
    if (!puzzle) return;
    setDisplayFen(puzzle.fen);
    setLastMove(undefined);
    setStatus('solving');
    setHintTier(0);
    setSpotlightOn(false);
    setHadWrongAttempt(false);
    setWrongMessage('');
    setCoachText('');
    setCoachMeta('');
    setShowingBlunderDemo(false);
    setEngineEval(null);
    startMsRef.current = Date.now();
    setElapsedSec(0);

    stockfishEngine.analyze(puzzle.fen, 13, (ev) => {
      setEngineEval(ev);
    });

    return () => {
      stockfishEngine.stop();
    };
  }, [puzzle?.id]);

  useEffect(() => {
    if (status === 'solved') return;
    const t = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startMsRef.current) / 1000));
    }, 250);
    return () => clearInterval(t);
  }, [status, puzzle?.id]);

  useEffect(() => {
    if (!puzzle) return;
    if (status !== 'solved' && hintTier < 3) return;
    if (coachText || coachLoading) return;

    let cancelled = false;
    setCoachLoading(true);
    fetchGroundedCoachExplanation(puzzle, pattern, aiConfig).then((res) => {
      if (cancelled) return;
      setCoachText(res.text);
      setCoachMeta(
        res.cached
          ? 'Cached (0ms)'
          : res.source === 'deterministic'
            ? 'Verified Engine Facts'
            : `${res.source.toUpperCase()} Coach`
      );
      setCoachLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [status, hintTier, puzzle, pattern, aiConfig, coachText, coachLoading]);

  const legalDests = useMemo(() => {
    if (!displayFen) return new Map<Key, Key[]>();
    try {
      return getLegalDests(displayFen);
    } catch {
      return new Map<Key, Key[]>();
    }
  }, [displayFen]);

  const shapes: DrawShape[] = useMemo(() => {
    if (!puzzle) return [];
    const arr: DrawShape[] = [];
    const bmFrom = puzzle.best_move_uci.slice(0, 2) as Key;
    const bmTo = puzzle.best_move_uci.slice(2, 4) as Key;
    const mpFrom = puzzle.move_played_uci.slice(0, 2) as Key;
    const mpTo = puzzle.move_played_uci.slice(2, 4) as Key;

    if (status === 'solving' || status === 'wrong') {
      if (hintTier >= 1) {
        arr.push({ orig: bmFrom, brush: 'green' });
      }
      if (hintTier >= 2) {
        arr.push({ orig: bmFrom, dest: bmTo, brush: 'green' });
        if (puzzle.refutation_uci.length >= 4) {
          arr.push({
            orig: puzzle.refutation_uci.slice(0, 2) as Key,
            dest: puzzle.refutation_uci.slice(2, 4) as Key,
            brush: 'yellow',
          });
        }
      }
    }

    if (status === 'solved' || showingBlunderDemo) {
      arr.push({ orig: mpFrom, dest: mpTo, brush: 'red' });
      arr.push({ orig: bmFrom, dest: bmTo, brush: 'green' });
      if (puzzle.refutation_uci.length >= 4) {
        arr.push({
          orig: puzzle.refutation_uci.slice(0, 2) as Key,
          dest: puzzle.refutation_uci.slice(2, 4) as Key,
          brush: 'yellow',
        });
      }
    }
    return arr;
  }, [puzzle, status, hintTier, showingBlunderDemo]);

  const ghostTwins = useMemo(() => {
    if (!puzzle) return [];
    return puzzle.ghost_twin_ids
      .map((gid) => allPuzzlesMap.get(gid))
      .filter((p): p is Puzzle => Boolean(p));
  }, [puzzle, allPuzzlesMap]);

  if (!puzzle) {
    return (
      <div className="rounded-lg pro-card p-10 text-center">
        <p className="text-sm font-bold text-[var(--ink-primary)]">No positions matched this filter.</p>
        <button
          onClick={onBackToDashboard}
          className="mt-4 px-4 py-2 rounded-md pro-btn-primary text-xs cursor-pointer"
        >
          Back to Archetypes
        </button>
      </div>
    );
  }

  const chessCom = getChessComAnalysisUrl(puzzle);

  const handleUserMove = (orig: Key, dest: Key) => {
    if (status === 'solved') return;
    const chess = new Chess(puzzle.fen);
    let moveObj;
    try {
      moveObj = chess.move({ from: orig, to: dest, promotion: 'q' });
    } catch {
      return;
    }
    if (!moveObj) return;

    const uci = `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`;
    const isBest =
      uci === puzzle.best_move_uci ||
      `${moveObj.from}${moveObj.to}` === puzzle.best_move_uci.slice(0, 4) ||
      chess.isCheckmate();

    if (isBest) {
      setDisplayFen(chess.fen());
      setLastMove([orig, dest]);
      setStatus('solved');
      setSpotlightOn(true);
      setWrongMessage('');
      sfx.success();
      if (!hadWrongAttempt) setStreak((s) => s + 1);
    } else {
      setHadWrongAttempt(true);
      setStreak(0);
      setStatus('wrong');
      setSpotlightOn(true);
      sfx.blunder();

      const repeatedOwnBlunder =
        uci.slice(0, 4) === puzzle.move_played_uci.slice(0, 4);

      if (repeatedOwnBlunder) {
        setWrongMessage(
          `You repeated your original game blunder (${puzzle.move_played_san}). Refutation: ${puzzle.refutation_san || 'loses immediately'}.`
        );
      } else {
        setWrongMessage(
          `${moveObj.san} misses the refutation. Inspect the spotlighted squares and try again.`
        );
      }

      setDisplayFen(chess.fen());
      setLastMove([orig, dest]);
      setTimeout(() => {
        setDisplayFen(puzzle.fen);
        setLastMove(undefined);
      }, 650);
    }
  };

  const handleReplayBlunder = () => {
    const chess = new Chess(puzzle.fen);
    try {
      const m1 = chess.move({
        from: puzzle.move_played_uci.slice(0, 2),
        to: puzzle.move_played_uci.slice(2, 4),
        promotion: puzzle.move_played_uci[4] || 'q',
      });
      if (!m1) return;
      setShowingBlunderDemo(true);
      setSpotlightOn(true);
      setDisplayFen(chess.fen());
      setLastMove([m1.from as Key, m1.to as Key]);
      sfx.move();

      if (puzzle.refutation_uci.length >= 4) {
        setTimeout(() => {
          try {
            const m2 = chess.move({
              from: puzzle.refutation_uci.slice(0, 2),
              to: puzzle.refutation_uci.slice(2, 4),
              promotion: puzzle.refutation_uci[4] || 'q',
            });
            if (m2) {
              setDisplayFen(chess.fen());
              setLastMove([m2.from as Key, m2.to as Key]);
              sfx.capture();
            }
          } catch {
            // ignore
          }
        }, 700);
      }
    } catch {
      // ignore
    }
  };

  const handleResetPosition = () => {
    setShowingBlunderDemo(false);
    setDisplayFen(puzzle.fen);
    setLastMove(undefined);
  };

  const handleGradeAndNext = (grade: FsrsGrade) => {
    const solveMs = Date.now() - startMsRef.current;
    const rec = schedulePuzzleReview(puzzle, reviews[puzzle.id], grade, solveMs);
    onRecordReview(rec);
    setIdx((prev) => (prev + 1) % queue.length);
  };

  const handleRevealSolution = () => {
    setHadWrongAttempt(true);
    setStreak(0);
    const chess = new Chess(puzzle.fen);
    try {
      const m = chess.move({
        from: puzzle.best_move_uci.slice(0, 2),
        to: puzzle.best_move_uci.slice(2, 4),
        promotion: puzzle.best_move_uci[4] || 'q',
      });
      if (m) {
        setDisplayFen(chess.fen());
        setLastMove([m.from as Key, m.to as Key]);
      }
    } catch {
      // ignore
    }
    setStatus('solved');
    setSpotlightOn(true);
  };

  const intervals = previewIntervals(reviews[puzzle.id]);
  const hideArchetypeName = mode === 'blind_fsrs' && status !== 'solved';

  return (
    <div className="space-y-5">
      {/* Top Session Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg pro-card px-4 py-2.5">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Archetypes</span>
          </button>
          <span className="text-[var(--border-strong)]">|</span>
          <span
            className={`text-[11px] font-bold px-2.5 py-0.5 rounded border ${
              customQueueLabel
                ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent-border)]'
                : mode === 'blind_fsrs'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent-border)]'
                  : 'bg-[var(--success-soft)] text-[var(--success-text)] border-[var(--success-border)]'
            }`}
          >
            {customQueueLabel ||
              (mode === 'blind_fsrs' ? 'Blind Interleaved FSRS' : 'Blocked Immersion')}
          </span>
          <span className="text-xs font-bold text-[var(--ink-secondary)] hidden sm:inline">
            {hideArchetypeName ? (
              <span className="font-note text-base text-[var(--ink-muted)]">
                ↳ pattern hidden until solved
              </span>
            ) : (
              pattern?.short_name
            )}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded pro-panel font-mono-chess text-xs font-semibold text-[var(--ink-primary)]">
            <Clock className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
            <span>{elapsedSec}s</span>
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded pro-panel font-mono-chess text-xs font-bold text-[var(--ink-primary)]">
            <span>Streak: {streak}</span>
          </div>

          <button
            onClick={onToggleHumanFixable}
            className={`px-2.5 py-1 rounded text-xs font-bold border transition-colors cursor-pointer ${
              humanFixableOnly
                ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success-text)]'
                : 'pro-panel text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
            title="Filter to errors Maia-3 predicts a player +200 Elo above you catches immediately"
          >
            {humanFixableOnly ? 'Maia Fixable Only' : 'All Errors'}
          </button>

          <button
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setSoundMuted(next);
            }}
            className="p-1.5 rounded pro-panel text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
            title={muted ? 'Unmute sounds' : 'Mute sounds'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Split Stage: Board + Coaching Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3">
          <DojoBoard
            fen={displayFen || puzzle.fen}
            orientation={puzzle.my_color}
            turnColor={puzzle.my_color}
            dests={status === 'solved' || showingBlunderDemo ? new Map() : legalDests}
            lastMove={lastMove}
            shapes={shapes}
            spotlightActive={spotlightOn}
            spotlightSquares={puzzle.spotlight_squares}
            interactive={status !== 'solved' && !showingBlunderDemo}
            showEvalBar={true}
            engineEval={engineEval}
            onUserMove={handleUserMove}
          />

          {/* Board Controls */}
          <div className="max-w-[560px] mx-auto flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setSpotlightOn((s) => !s)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold border transition-colors cursor-pointer ${
                  spotlightOn
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-text)]'
                    : 'pro-btn-outline'
                }`}
              >
                {spotlightOn ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>Geometry Spotlight</span>
              </button>

              {status !== 'solved' && (
                <button
                  onClick={() => setHintTier((t) => Math.min(3, t + 1) as 0 | 1 | 2 | 3)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs pro-btn-outline cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-[var(--warn-text)]" />
                  <span>
                    {hintTier === 0
                      ? 'Hint 1: Piece'
                      : hintTier === 1
                        ? 'Hint 2: Threat'
                        : hintTier === 2
                          ? 'Hint 3: Coach'
                          : 'Max Hint'}
                  </span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <a
                href={chessCom.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold border border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success-text)] hover:opacity-90 transition-opacity"
                title={
                  chessCom.isFullGame
                    ? `Open full Game #${puzzle.game_idx} on Chess.com Analysis`
                    : `Open this position from Game #${puzzle.game_idx} on Chess.com Analysis`
                }
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Analyze on Chess.com</span>
              </a>

              <button
                onClick={handleReplayBlunder}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] hover:opacity-90 transition-opacity cursor-pointer"
                title="Replay the blunder played in the real game + opponent's refutation"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Replay Blunder</span>
              </button>

              {showingBlunderDemo && (
                <button
                  onClick={handleResetPosition}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs pro-btn-outline cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}

              {status !== 'solved' && (
                <button
                  onClick={handleRevealSolution}
                  className="px-2.5 py-1.5 rounded-md text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                >
                  Show Answer
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Coaching Sidebar */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-lg pro-card p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
              <div className="flex items-center gap-2">
                <span
                  className={`w-3 h-3 rounded-full border ${
                    puzzle.my_color === 'white'
                      ? 'bg-white border-slate-400'
                      : 'bg-slate-900 border-slate-500'
                  }`}
                />
                <span className="text-sm font-extrabold text-[var(--ink-primary)] capitalize">
                  {puzzle.my_color} to move
                </span>
              </div>
              <a
                href={chessCom.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono-chess text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
              >
                <span>
                  Game #{puzzle.game_idx} · Move {Math.ceil(puzzle.ply / 2)} · {idx + 1}/{queue.length}
                </span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {status === 'solving' && (
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed font-medium">
                You dropped{' '}
                <span className="font-mono-chess text-[var(--accent-text)] font-bold">
                  -{puzzle.wdl_drop}%
                </span>{' '}
                win probability in this position. Find the move that preserves or wins the game.
              </p>
            )}

            {status === 'wrong' && (
              <div className="flex items-start gap-2.5 p-3 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs font-semibold text-[var(--ink-primary)]">
                <XCircle className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
                <span>{wrongMessage}</span>
              </div>
            )}

            {status === 'solved' && (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 p-3 rounded-md bg-[var(--success-soft)] border border-[var(--success-border)] text-xs">
                  <CheckCircle2 className="w-4 h-4 text-[var(--success-text)] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-extrabold text-[var(--success-text)]">
                      Optimal move found: {puzzle.best_move_san} ({elapsedSec}s)
                    </div>
                    <div className="mt-1 text-[var(--ink-secondary)] font-mono-chess text-[11px]">
                      Played: <span className="text-[var(--accent-text)] font-bold">{puzzle.move_played_san}</span> (-{puzzle.wdl_drop}% WDL)
                      {puzzle.refutation_san && (
                        <>
                          {' '}· Refutation: <span className="text-[var(--ink-primary)] font-bold">{puzzle.refutation_san}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      FSRS Recall Grade
                    </span>
                    <span className="font-note text-sm text-[var(--ink-muted)]">
                      ↳ schedules next review
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        ['again', 'Again', 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-text)]'],
                        ['hard', 'Hard', 'bg-[var(--warn-soft)] border-[var(--warn-border)] text-[var(--warn-text)]'],
                        ['good', 'Good', 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success-text)]'],
                        ['easy', 'Easy', 'pro-panel text-[var(--ink-primary)]'],
                      ] as const
                    ).map(([grade, label, cls]) => (
                      <button
                        key={grade}
                        onClick={() => handleGradeAndNext(grade)}
                        className={`flex flex-col items-center py-2 px-1 rounded-md border text-xs font-bold hover:opacity-85 transition-opacity cursor-pointer ${cls}`}
                      >
                        <span>{label}</span>
                        <span className="font-mono-chess text-[10px] opacity-80 mt-0.5">
                          {intervals[grade]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {status !== 'solved' && (
              <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1.5 font-mono-chess text-[11px]">
                  <Cpu className="w-3.5 h-3.5" />
                  {engineEval ? `Stockfish WASM d${engineEval.depth}` : 'Engine standby'}
                </span>
                <button
                  onClick={() => setIdx((prev) => (prev + 1) % queue.length)}
                  className="inline-flex items-center gap-1 font-bold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <span>Skip</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {(!hideArchetypeName || hintTier >= 3) && pattern && (
            <div className="rounded-lg pro-card p-4 space-y-2">
              <div className="flex items-center gap-2 text-[11px] font-bold text-[var(--accent-text)] uppercase tracking-wider">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{pattern.title}</span>
              </div>
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed font-medium">
                {pattern.mental_checklist}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {puzzle.tags.map((t) => (
                  <span
                    key={t}
                    className="font-mono-chess text-[10px] px-2 py-0.5 rounded pro-panel text-[var(--ink-muted)]"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            </div>
          )}

          {(status === 'solved' || hintTier >= 3) && (
            <div className="rounded-lg pro-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--ink-primary)] uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                  <span>Grounded Analysis</span>
                </div>
                {coachMeta && (
                  <span className="font-mono-chess text-[10px] px-2 py-0.5 rounded pro-panel text-[var(--ink-muted)]">
                    {coachMeta}
                  </span>
                )}
              </div>

              {coachLoading ? (
                <div className="space-y-2 animate-pulse py-2">
                  <div className="h-3 bg-[var(--border)] rounded w-5/6" />
                  <div className="h-3 bg-[var(--border)] rounded w-4/6" />
                  <div className="h-3 bg-[var(--border)] rounded w-3/4" />
                </div>
              ) : (
                <div className="text-xs text-[var(--ink-secondary)] leading-relaxed whitespace-pre-line font-medium">
                  {coachText.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
                    part.startsWith('**') && part.endsWith('**') ? (
                      <strong key={i} className="text-[var(--ink-primary)] font-bold">
                        {part.slice(2, -2)}
                      </strong>
                    ) : (
                      <span key={i}>{part}</span>
                    )
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {(status === 'wrong' || status === 'solved') && ghostTwins.length > 0 && (
        <GhostTwinsStrip
          twins={ghostTwins}
          onSelectTwin={(twin) => {
            onJumpToPuzzle(twin);
          }}
        />
      )}
    </div>
  );
}
