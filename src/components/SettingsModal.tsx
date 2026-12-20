import { useEffect, useState } from 'react';
import { X, Cloud, CloudOff, Sparkles, Trash2, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import type { AIConfig, AIProvider } from '../types';
import {
  isEnvSupabaseConfigured,
  loadCloudConfig,
  type CloudSyncConfig,
} from '../lib/supabase';

interface SettingsModalProps {
  open: boolean;
  aiConfig: AIConfig;
  dataSource: 'supabase' | 'local';
  syncing: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;
  onSaveAI: (cfg: AIConfig) => void;
  onSaveCloud: (cfg: CloudSyncConfig) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onResetProgress: () => Promise<void>;
  onClose: () => void;
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Not synced yet';
  try {
    return `Synced ${new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  } catch {
    return 'Synced';
  }
}

export function SettingsModal({
  open,
  aiConfig,
  dataSource,
  syncing,
  lastSyncedAt,
  syncError,
  onSaveAI,
  onSaveCloud,
  onSyncNow,
  onResetProgress,
  onClose,
}: SettingsModalProps) {
  const [provider, setProvider] = useState<AIProvider>(aiConfig.provider);
  const [apiKey, setApiKey] = useState(aiConfig.apiKey);
  const [model, setModel] = useState(aiConfig.model);

  const [cloudUrl, setCloudUrl] = useState('');
  const [cloudAnonKey, setCloudAnonKey] = useState('');
  const [profileId, setProfileId] = useState('main');
  const [showManualKeys, setShowManualKeys] = useState(false);

  useEffect(() => {
    if (!open) return;
    setProvider(aiConfig.provider);
    setApiKey(aiConfig.apiKey);
    setModel(aiConfig.model);
    const c = loadCloudConfig();
    setCloudUrl(c.url);
    setCloudAnonKey(c.anonKey);
    setProfileId(c.profileId);
    setShowManualKeys(!isEnvSupabaseConfigured && !c.url);
  }, [open, aiConfig]);

  if (!open) return null;

  const handleProviderChange = (next: AIProvider) => {
    setProvider(next);
    if (next === 'groq') setModel('llama-3.3-70b-versatile');
    else if (next === 'gemini') setModel('gemini-3.5-flash-lite');
  };

  const handleSaveAll = async () => {
    onSaveAI({ provider, apiKey: apiKey.trim(), model: model.trim() });
    await onSaveCloud({
      url: cloudUrl.trim(),
      anonKey: cloudAnonKey.trim(),
      profileId: profileId.trim() || 'main',
    });
    onClose();
  };

  const isCloud = dataSource === 'supabase';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-lg pro-card p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between pb-3 border-b border-[var(--border)]">
          <div>
            <div className="font-mono-chess text-[10px] font-bold uppercase tracking-widest text-[var(--accent-text)]">
              SYSTEM CONFIGURATION
            </div>
            <h2 className="text-lg font-extrabold text-[var(--ink-primary)] mt-0.5">
              GhodaBKL.com · Cloud Sync &amp; AI
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cross-Device Cloud Sync Section */}
        <div className="space-y-3">
          <div className="rounded-md pro-panel p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {isCloud ? (
                  <Cloud className="w-4 h-4 text-[var(--success-text)] shrink-0" />
                ) : (
                  <CloudOff className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--ink-primary)]">
                    Cross-Device Cloud Sync
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)] truncate">
                    {isCloud
                      ? `Supabase Postgres · ${formatSyncTime(lastSyncedAt)}`
                      : 'Local browser only (add Supabase to sync devices)'}
                  </div>
                </div>
              </div>

              <span
                className={`text-[10px] font-mono-chess font-bold px-2 py-0.5 rounded border shrink-0 ${
                  isCloud
                    ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success-text)]'
                    : 'border-[var(--border)] text-[var(--ink-secondary)]'
                }`}
              >
                {syncing ? 'SYNCING' : isCloud ? 'CLOUD' : 'LOCAL'}
              </span>
            </div>

            {syncError && (
              <div className="rounded bg-[var(--accent-soft)] border border-[var(--accent-border)] px-2.5 py-1.5 font-mono-chess text-[10px] text-[var(--accent-text)] break-words">
                Sync error: {syncError}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <label className="text-[11px] font-bold text-[var(--ink-secondary)] shrink-0">
                  Sync Profile:
                </label>
                <input
                  type="text"
                  value={profileId}
                  onChange={(e) => setProfileId(e.target.value)}
                  placeholder="main"
                  className="w-full max-w-[140px] rounded bg-[var(--surface)] border border-[var(--border)] px-2 py-1 text-xs font-mono-chess text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <button
                type="button"
                onClick={() => onSyncNow()}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded pro-btn-outline text-[11px] cursor-pointer disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                <span>Sync Now</span>
              </button>
            </div>
          </div>

          {/* Optional manual Supabase credentials (if not set in Render Environment) */}
          <button
            type="button"
            onClick={() => setShowManualKeys((v) => !v)}
            className="w-full flex items-center justify-between text-[11px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <span>
              {isEnvSupabaseConfigured
                ? 'Supabase Env Vars Active (Override Credentials)'
                : 'Enter Supabase Project URL & Anon Key'}
            </span>
            {showManualKeys ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showManualKeys && (
            <div className="space-y-2.5 rounded-md pro-panel p-3">
              <div>
                <label className="block text-[11px] font-bold text-[var(--ink-secondary)] mb-1">
                  Supabase Project URL
                </label>
                <input
                  type="url"
                  value={cloudUrl}
                  onChange={(e) => setCloudUrl(e.target.value)}
                  placeholder="https://xxxxxxxx.supabase.co"
                  className="w-full rounded bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1.5 text-xs font-mono-chess text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--ink-secondary)] mb-1">
                  Supabase Publishable / Anon Key
                </label>
                <input
                  type="password"
                  value={cloudAnonKey}
                  onChange={(e) => setCloudAnonKey(e.target.value)}
                  placeholder="eyJ... or sb_publishable_..."
                  className="w-full rounded bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1.5 text-xs font-mono-chess text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <p className="font-note text-sm text-[var(--ink-muted)] leading-tight">
                ↳ Tip: add VITE_SUPABASE_URL &amp; VITE_SUPABASE_ANON_KEY in Render so all devices connect automatically
              </p>
            </div>
          )}
        </div>

        {/* Grounded AI Coach Config */}
        <div className="space-y-3 pt-2 border-t border-[var(--border)]">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)] uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            <span>Grounded AI Coach (Optional Free Tier)</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['groq', 'gemini', 'none'] as const).map((p) => (
              <button
                key={p}
                onClick={() => handleProviderChange(p)}
                className={`py-2 rounded-md text-xs font-bold border uppercase cursor-pointer transition-colors ${
                  provider === p
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-text)]'
                    : 'pro-panel text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {p === 'none' ? 'Offline' : p}
              </button>
            ))}
          </div>

          {provider !== 'none' && (
            <>
              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                  Free API Key ({provider === 'groq' ? 'console.groq.com' : 'aistudio.google.com'})
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={provider === 'groq' ? 'gsk_...' : 'AIza...'}
                  className="w-full rounded-md pro-panel px-3 py-2 text-xs font-mono-chess text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <p className="font-note text-sm text-[var(--ink-muted)] mt-1 leading-tight">
                  ↳ stored only in your browser · coach explanations sync via cloud cache
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                  Model Identifier
                </label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded-md pro-panel px-3 py-2 text-xs font-mono-chess text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
          <button
            onClick={() => {
              const msg = isCloud
                ? `Reset ALL FSRS & heatmap progress for profile "${profileId}" on this device AND in the cloud?`
                : 'Reset all local FSRS & heatmap progress?';
              if (window.confirm(msg)) {
                onResetProgress();
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent-text)] hover:underline cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset Progress</span>
          </button>

          <button
            onClick={handleSaveAll}
            disabled={syncing}
            className="px-4 py-2 rounded-md pro-btn-primary text-xs cursor-pointer disabled:opacity-50"
          >
            {syncing ? 'Syncing...' : 'Save & Sync'}
          </button>
        </div>
      </div>
    </div>
  );
}
