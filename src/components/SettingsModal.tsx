import { useState } from 'react';
import { X, Database, Sparkles, Trash2 } from 'lucide-react';
import type { AIConfig, AIProvider } from '../types';
import { isSupabaseConfigured } from '../lib/supabase';

interface SettingsModalProps {
  open: boolean;
  aiConfig: AIConfig;
  dataSource: 'supabase' | 'local';
  onSaveAI: (cfg: AIConfig) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  aiConfig,
  dataSource,
  onSaveAI,
  onResetProgress,
  onClose,
}: SettingsModalProps) {
  const [provider, setProvider] = useState<AIProvider>(aiConfig.provider);
  const [apiKey, setApiKey] = useState(aiConfig.apiKey);
  const [model, setModel] = useState(aiConfig.model);

  if (!open) return null;

  const handleProviderChange = (next: AIProvider) => {
    setProvider(next);
    if (next === 'groq') setModel('llama-3.3-70b-versatile');
    else if (next === 'gemini') setModel('gemini-2.5-flash');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-lg pro-card p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between pb-3 border-b border-[var(--border)]">
          <div>
            <div className="font-mono-chess text-[10px] font-bold uppercase tracking-widest text-[var(--accent-text)]">
              SYSTEM CONFIGURATION
            </div>
            <h2 className="text-lg font-extrabold text-[var(--ink-primary)] mt-0.5">
              GhodaBKL.com · AI &amp; Sync
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-md pro-panel p-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Database className="w-4 h-4 text-[var(--ink-secondary)]" />
            <div>
              <div className="text-xs font-bold text-[var(--ink-primary)]">Storage Backend</div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                {dataSource === 'supabase'
                  ? 'Supabase Cloud Postgres (Synced)'
                  : isSupabaseConfigured
                    ? 'Supabase configured (fallback active)'
                    : 'Static CDN + Browser localStorage'}
              </div>
            </div>
          </div>
          <span
            className={`text-[10px] font-mono-chess font-bold px-2 py-0.5 rounded border ${
              dataSource === 'supabase'
                ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success-text)]'
                : 'border-[var(--border)] text-[var(--ink-secondary)]'
            }`}
          >
            {dataSource === 'supabase' ? 'CLOUD' : 'LOCAL'}
          </span>
        </div>

        <div className="space-y-3">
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
                  ↳ stored only in your browser · responses cached per position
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
              if (window.confirm('Reset all local FSRS review progress?')) {
                onResetProgress();
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent-text)] hover:underline cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset Progress</span>
          </button>

          <button
            onClick={() => {
              onSaveAI({ provider, apiKey: apiKey.trim(), model: model.trim() });
              onClose();
            }}
            className="px-4 py-2 rounded-md pro-btn-primary text-xs cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
