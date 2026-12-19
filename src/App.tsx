import { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, Swords, BarChart3, Settings } from 'lucide-react';
import { ArchetypeGrid } from './components/ArchetypeGrid';
import { PatternDojo } from './components/PatternDojo';
import { AutopsyView } from './components/AutopsyView';
import { SettingsModal } from './components/SettingsModal';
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

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex flex-col items-center justify-center gap-3 text-slate-300">
        <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
        <p className="font-mono-chess text-xs text-slate-400">Loading 2,885 personalized pattern drills...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0E14]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            onClick={() => setTab('archetypes')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-slate-950 font-black text-base shadow-lg shadow-emerald-500/20">
              ♞
            </div>
            <div className="text-left leading-tight">
              <div className="text-sm font-bold tracking-tight text-white">PatternDojo</div>
              <div className="font-mono-chess text-[10px] text-emerald-400">
                850-Game Neural Autopsy
              </div>
            </div>
          </button>

          <nav className="flex items-center gap-1 bg-[#131824] p-1 rounded-xl border border-slate-800/80">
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
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  tab === id
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <button
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131824] border border-slate-800 hover:border-slate-700 text-xs text-slate-300 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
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
  );
}

export default App;