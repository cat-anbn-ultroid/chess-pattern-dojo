import { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, Swords, BarChart3, Settings } from 'lucide-react';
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
import type { AIConfig, DojoMode, PatternArchetype, Puzzle, ReviewRecord } from './types';

type Tab = 'archetypes' | 'dojo' | 'autopsy';

export function App() {
  const [loading, setLoading] = useState(true);
  const [dataSource, setDataSource] = useState<'supabase' | 'local'>('local');
  const [patterns, setPatterns] = useState<PatternArchetype[]>([]);
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  const [reviews, setReviews] = useState<Record<string, ReviewRecord>>({});
  const [tab, setTab] = useState<Tab>('archetypes');
  const [dojoMode, setDojoMode] = useState<DojoMode>('blind_fsrs');
  const [selectedCluster, setSelectedCluster] = useState<number | null>(null);
  const [humanFixableOnly, setHumanFixableOnly] = useState(true);
  const [priorityFrontPuzzle, setPriorityFrontPuzzle] = useState<Puzzle | null>(null);
  const [customDrill, setCustomDrill] = useState<{
    label: string;
    puzzles: Puzzle[];
    preserveAll?: boolean;
  } | null>(null);
  const [aiConfig, setAiConfig] = useState<AIConfig>(() => loadAIConfig());
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    loadInitialDataset().then(({ patterns: pats, puzzles: puzs, reviews: revs, source }) => {
      setPatterns(pats);
      setPuzzles(puzs);
      setReviews(revs);
      setDataSource(source);
      setLoading(false);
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
    // Intentionally keep queue stable while solving until mode/cluster/filter/jump changes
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
    preserveAll?: boolean
  ) => {
    setCustomDrill({ label, puzzles: filteredPuzzles, preserveAll });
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
    saveReviewRecord(record);
  };

  return (
    <div className="relative min-h-screen text-[#F6EFE2] flex flex-col">
      {/* Fixed Moonlit Castle Background */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/images/castle-bg.jpg')" }}
      />
      {/* Subtle Twilight Vignette so text & boards pop while keeping castle, moon & lantern visible */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 bg-gradient-to-b from-[#0A0E17]/60 via-[#0D121F]/48 to-[#090C14]/78"
      />

      {/* Continuous Falling Snow Overlay */}
      <SnowfallCanvas />

      {loading ? (
        <div className="relative z-10 min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center">
          <img
            src="/images/knight-logo.png"
            alt="GhodaBKL.com Knight"
            className="w-24 h-24 object-contain drop-shadow-[0_0_24px_rgba(243,198,105,0.45)] animate-pulse"
          />
          <h1 className="font-display text-2xl font-black text-[#FFF7E6]">GhodaBKL.com</h1>
          <p className="font-hand text-xl text-[#F3C669]">
            Summoning 2,885 personalized pattern drills...
          </p>
        </div>
      ) : (
        <div className="relative z-10 flex flex-col min-h-screen">
          {/* Top Navbar */}
          <header className="sticky top-0 z-30 border-b border-[#F3C669]/25 bg-[#0D121E]/80 backdrop-blur-md shadow-lg shadow-black/40">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
              <button
                onClick={() => setTab('archetypes')}
                className="flex items-center gap-3 cursor-pointer group"
              >
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#1C2438] to-[#0D111C] border border-[#F3C669]/55 p-1 flex items-center justify-center shadow-lg shadow-black/50 group-hover:scale-105 transition-transform">
                  <img
                    src="/images/knight-logo.png"
                    alt="GhodaBKL.com Logo"
                    className="w-full h-full object-contain drop-shadow"
                  />
                </div>
                <div className="text-left leading-tight">
                  <div className="font-display text-lg sm:text-xl font-black tracking-wide text-[#FFF7E6] group-hover:text-[#F3C669] transition-colors">
                    GhodaBKL<span className="text-[#F3C669]">.com</span>
                  </div>
                  <div className="font-hand text-sm text-[#D8CEBC] -mt-0.5">
                    850-Game Moonlit Blunder Dojo
                  </div>
                </div>
              </button>

              <nav className="flex items-center gap-1 bg-[#0A0E18]/85 p-1 rounded-xl border border-[#F3C669]/25">
                {(
                  [
                    ['archetypes', 'Archetypes', LayoutGrid],
                    ['dojo', 'Dojo', Swords],
                    ['autopsy', 'Autopsy', BarChart3],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-black tracking-wide transition-all cursor-pointer ${
                      tab === id
                        ? 'bg-gradient-to-r from-[#E6B34B] to-[#F3C669] text-[#121622] shadow'
                        : 'text-[#D8CEBC] hover:text-[#FFF7E6]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>{label}</span>
                  </button>
                ))}
              </nav>

              <button
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A0E18]/85 border border-[#F3C669]/30 hover:border-[#F3C669]/70 text-xs font-extrabold text-[#FFF7E6] cursor-pointer transition-colors"
              >
                <Settings className="w-3.5 h-3.5 text-[#F3C669]" />
                <span className="hidden sm:inline">AI & Sync</span>
              </button>
            </div>
          </header>

          {/* Main Content */}
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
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
                onToggleHumanFixable={() => setHumanFixableOnly((v) => !v)}
                onRecordReview={handleRecordReview}
                onJumpToPuzzle={handleJumpToPuzzle}
                onBackToDashboard={() => setTab('archetypes')}
              />
            )}

            {tab === 'autopsy' && (
              <AutopsyView
                patterns={patterns}
                puzzles={puzzles}
                onStartBlocked={handleStartBlocked}
                onStartCustomDrill={handleStartCustomDrill}
              />
            )}
          </main>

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
