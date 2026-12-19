import { useCallback, useEffect, useMemo, useState } from 'react';
import { Settings, Sun, Moon, ArrowRight } from 'lucide-react';
import { ArchetypeGrid } from './components/ArchetypeGrid';
import { PatternDojo } from './components/PatternDojo';
import { AutopsyView } from './components/AutopsyView';
import { SettingsModal } from './components/SettingsModal';
import { SnowfallCanvas } from './components/SnowfallCanvas';
import {
  clearLocalReviews,
  loadInitialDataset,
  saveReviewRecord,
} from './lib/supabase';
import { buildDojoQueue } from './lib/fsrsStore';
import { loadAIConfig, saveAIConfig } from './lib/aiCoach';
import type { AIConfig, DojoMode, PatternArchetype, Puzzle, ReviewRecord, ThemeMode } from './types';

type Tab = 'archetypes' | 'dojo' | 'autopsy';

const THEME_STORAGE_KEY = 'ghodabkl_theme_v1';
const SOLVED_STORAGE_KEY = 'ghodabkl_solved_puzzles_v1';

function loadSavedSolvedIds(): string[] {
  try {
    const raw = localStorage.getItem(SOLVED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [loading, setLoading] = useState(true);
  const [dataSource, setDataSource] = useState<'supabase' | 'local'>('local');
  const [patterns, setPatterns] = useState<PatternArchetype[]>([]);
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  const [reviews, setReviews] = useState<Record<string, ReviewRecord>>({});
  const [extraSolvedIds, setExtraSolvedIds] = useState<string[]>(() => loadSavedSolvedIds());
  const [tab, setTab] = useState<Tab>('archetypes');
  const [dojoMode, setDojoMode] = useState<DojoMode>('blind_fsrs');
  const [selectedCluster, setSelectedCluster] = useState<number | null>(null);
  const [humanFixableOnly, setHumanFixableOnly] = useState(true);
  const [priorityFrontPuzzle, setPriorityFrontPuzzle] = useState<Puzzle | null>(null);
  const [customDrill, setCustomDrill] = useState<{
    label: string;
    puzzles: Puzzle[];
    preserveAll?: boolean;
    originTab?: 'archetypes' | 'autopsy';
  } | null>(null);
  const [aiConfig, setAiConfig] = useState<AIConfig>(() => loadAIConfig());
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    loadInitialDataset().then(({ patterns: pats, puzzles: puzs, reviews: revs, source }) => {
      setPatterns(pats);
      setPuzzles(puzs);
      setReviews(revs);
      setDataSource(source);
      setLoading(false);
    });
  }, []);

  // Combined set of all remembered solved puzzles (both FSRS-reviewed and auto-marked on solve)
  const solvedIds = useMemo(() => {
    const s = new Set<string>(extraSolvedIds);
    for (const id of Object.keys(reviews)) {
      s.add(id);
    }
    return s;
  }, [extraSolvedIds, reviews]);

  const handleMarkSolved = useCallback((puzzleId: string) => {
    setExtraSolvedIds((prev) => {
      if (prev.includes(puzzleId)) return prev;
      const next = [...prev, puzzleId];
      try {
        localStorage.setItem(SOLVED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const patternsMap = useMemo(() => {
    const m = new Map<number, PatternArchetype>();
    for (const p of patterns) m.set(p.cluster_id, p);
    return m;
  }, [patterns]);

  const puzzlesMap = useMemo(() => {
    const m = new Map<string, Puzzle>();
    for (const p of puzzles) m.set(p.id, p);
    return m;
  }, [puzzles]);

  const dojoQueue = useMemo(() => {
    if (customDrill) {
      const filtered =
        !customDrill.preserveAll && humanFixableOnly
          ? customDrill.puzzles.filter((p) => p.maia_human_spots_best >= 0.55)
          : customDrill.puzzles;
      const list = filtered.length > 0 ? filtered : customDrill.puzzles;
      if (priorityFrontPuzzle) {
        return [priorityFrontPuzzle, ...list.filter((p) => p.id !== priorityFrontPuzzle.id)];
      }
      return list;
    }

    const base = buildDojoQueue(puzzles, reviews, {
      mode: dojoMode,
      clusterId: selectedCluster,
      humanFixableOnly,
    });
    if (priorityFrontPuzzle) {
      return [priorityFrontPuzzle, ...base.filter((p) => p.id !== priorityFrontPuzzle.id)];
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzles, dojoMode, selectedCluster, humanFixableOnly, priorityFrontPuzzle, customDrill]);

  const handleStartBlocked = (clusterId: number) => {
    setCustomDrill(null);
    setPriorityFrontPuzzle(null);
    setDojoMode('blocked');
    setSelectedCluster(clusterId);
    setTab('dojo');
  };

  const handleStartBlindFsrs = () => {
    setCustomDrill(null);
    setPriorityFrontPuzzle(null);
    setDojoMode('blind_fsrs');
    setSelectedCluster(null);
    setTab('dojo');
  };

  const handleStartCustomDrill = (
    label: string,
    filteredPuzzles: Puzzle[],
    startPuzzle?: Puzzle,
    preserveAll?: boolean,
    originTab?: 'archetypes' | 'autopsy'
  ) => {
    setCustomDrill({ label, puzzles: filteredPuzzles, preserveAll, originTab });
    setPriorityFrontPuzzle(startPuzzle ?? null);
    setDojoMode('blocked');
    setSelectedCluster(null);
    setTab('dojo');
  };

  const handleJumpToPuzzle = (target: Puzzle) => {
    setCustomDrill(null);
    setDojoMode('blocked');
    setSelectedCluster(target.cluster_id);
    setPriorityFrontPuzzle(target);
    setTab('dojo');
  };

  const handleRecordReview = (record: ReviewRecord) => {
    setReviews((prev) => ({ ...prev, [record.puzzle_id]: record }));
    handleMarkSolved(record.puzzle_id);
    saveReviewRecord(record);
  };

  const backTargetTab = customDrill?.originTab === 'autopsy' ? 'autopsy' : 'archetypes';
  const backLabel = backTargetTab === 'autopsy' ? 'Heatmap' : 'Archetypes';

  return (
    <div className="relative min-h-screen text-[var(--ink-primary)] flex flex-col">
      {/* Subtle Desaturated Architectural Castle Backdrop */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 bg-cover bg-center bg-no-repeat transition-all duration-300"
        style={{
          backgroundImage: "url('/images/castle-bg.jpg')",
          filter: 'var(--bg-filter)',
        }}
      />
      {/* Clean Neutral Scrim */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 transition-all duration-300"
        style={{ background: 'var(--scrim)' }}
      />

      {/* Continuous Minimalist Snowfall */}
      <SnowfallCanvas theme={theme} />

      {loading ? (
        <div className="relative z-10 min-h-screen flex flex-col items-center justify-center gap-3 px-4 text-center">
          <img
            src="/images/knight-logo.png"
            alt="GhodaBKL.com"
            className="w-14 h-14 object-contain"
          />
          <div className="font-heading text-lg font-extrabold text-[var(--ink-primary)]">
            GhodaBKL.com
          </div>
          <p className="font-mono-chess text-xs text-[var(--ink-muted)]">
            Loading 2,885 indexed positions...
          </p>
        </div>
      ) : (
        <div className="relative z-10 flex flex-col min-h-screen">
          {/* NPTEL-Style Top Institutional Utility Strip */}
          <div className="border-b border-[var(--border)] bg-[var(--surface-solid)] text-[11px]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 h-8 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-[var(--ink-muted)] font-mono-chess truncate">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                <span>759 MATCHED CHESS.COM GAMES · 2,885 POSITIONS · STOCKFISH 18 WASM + FSRS-5</span>
              </div>
              <button
                onClick={handleStartBlindFsrs}
                className="hidden sm:inline-flex items-center gap-1 font-bold text-[var(--accent-text)] hover:underline cursor-pointer shrink-0"
              >
                <span>Open Blind Queue</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Clean Architectural Navbar */}
          <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)] backdrop-blur-md">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
              <button
                onClick={() => setTab('archetypes')}
                className="flex items-center gap-3 cursor-pointer group"
              >
                <div className="w-10 h-10 rounded-md pro-panel p-1 flex items-center justify-center shrink-0">
                  <img
                    src="/images/knight-logo.png"
                    alt="GhodaBKL.com Logo"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="text-left leading-tight">
                  <div className="font-heading text-lg font-extrabold tracking-tight text-[var(--ink-primary)]">
                    GhodaBKL<span className="text-[var(--accent)]">.com</span>
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--ink-muted)] hidden sm:block">
                    Chess Pattern Diagnostics
                  </div>
                </div>
              </button>

              <nav className="flex items-center h-full gap-1 sm:gap-2">
                {(
                  [
                    ['archetypes', 'Archetypes'],
                    ['dojo', 'Practice Dojo'],
                    ['autopsy', 'Game Autopsy'],
                  ] as const
                ).map(([id, label]) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      onClick={() => setTab(id)}
                      className={`relative h-full px-2.5 sm:px-3.5 text-xs sm:text-[13px] font-bold transition-colors cursor-pointer ${
                        active
                          ? 'text-[var(--ink-primary)]'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <span>{label}</span>
                      {active && (
                        <span className="absolute inset-x-1 bottom-0 h-[2.5px] bg-[var(--accent)]" />
                      )}
                    </button>
                  );
                })}
              </nav>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center rounded-md pro-panel p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded transition-colors cursor-pointer ${
                      theme === 'light'
                        ? 'bg-[var(--ink-primary)] text-[var(--bg-base)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                    title="Switch to NPTEL Light Mode"
                  >
                    <Sun className="w-3 h-3" />
                    <span className="hidden md:inline">Light</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded transition-colors cursor-pointer ${
                      theme === 'dark'
                        ? 'bg-[var(--ink-primary)] text-[var(--bg-base)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                    title="Switch to Editorial Dark Mode"
                  >
                    <Moon className="w-3 h-3" />
                    <span className="hidden md:inline">Dark</span>
                  </button>
                </div>

                <button
                  onClick={() => setSettingsOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md pro-btn-outline text-xs cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                  <span className="hidden sm:inline">AI &amp; Sync</span>
                </button>
              </div>
            </div>
          </header>

          {/* Main Content */}
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7">
            {tab === 'archetypes' && (
              <ArchetypeGrid
                patterns={patterns}
                puzzles={puzzles}
                reviews={reviews}
                onStartBlocked={handleStartBlocked}
                onStartBlindFsrs={handleStartBlindFsrs}
                onStartCustomDrill={handleStartCustomDrill}
              />
            )}

            {tab === 'dojo' && (
              <PatternDojo
                mode={dojoMode}
                queue={dojoQueue}
                allPuzzlesMap={puzzlesMap}
                patternsMap={patternsMap}
                reviews={reviews}
                aiConfig={aiConfig}
                humanFixableOnly={humanFixableOnly}
                customQueueLabel={customDrill?.label ?? null}
                backLabel={backLabel}
                onToggleHumanFixable={() => setHumanFixableOnly((v) => !v)}
                onRecordReview={handleRecordReview}
                onMarkSolved={handleMarkSolved}
                onJumpToPuzzle={handleJumpToPuzzle}
                onBackToDashboard={() => setTab(backTargetTab)}
              />
            )}

            {tab === 'autopsy' && (
              <AutopsyView
                patterns={patterns}
                puzzles={puzzles}
                solvedIds={solvedIds}
                onStartBlocked={handleStartBlocked}
                onStartCustomDrill={handleStartCustomDrill}
              />
            )}
          </main>

          <footer className="border-t border-[var(--border)] bg-[var(--surface)] mt-8">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
              <div className="flex items-center gap-2 font-semibold">
                <span className="font-heading font-extrabold text-[var(--ink-primary)]">
                  GhodaBKL.com
                </span>
                <span>·</span>
                <span>Personal Chess Pattern Diagnostics</span>
              </div>
              <div className="font-mono-chess text-[11px]">
                Stockfish 18 WASM · FSRS-5 Spaced Repetition
              </div>
            </div>
          </footer>

          <SettingsModal
            open={settingsOpen}
            aiConfig={aiConfig}
            dataSource={dataSource}
            onSaveAI={(cfg) => {
              setAiConfig(cfg);
              saveAIConfig(cfg);
            }}
            onResetProgress={() => {
              clearLocalReviews();
              localStorage.removeItem(SOLVED_STORAGE_KEY);
              setExtraSolvedIds([]);
              setReviews({});
            }}
            onClose={() => setSettingsOpen(false)}
          />
        </div>
      )}
    </div>
  );
}

export default App;
