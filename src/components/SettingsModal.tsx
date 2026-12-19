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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#131824] border border-slate-800 p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Dojo Settings & Free AI Coach</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cloud Sync Status */}
        <div className="rounded-xl bg-[#0D111A] border border-slate-800 p-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Database className="w-4 h-4 text-emerald-400" />
            <div>
              <div className="text-xs font-semibold text-slate-200">Storage Backend</div>
              <div className="text-[11px] text-slate-400">
                {dataSource === 'supabase'
                  ? 'Supabase Cloud Postgres (Synced)'
                  : isSupabaseConfigured
                    ? 'Supabase configured (fallback active)'
                    : 'Local Static CDN + Browser Storage'}
              </div>
            </div>
          </div>
          <span
            className={`text-[10px] font-mono-chess px-2 py-0.5 rounded-full ${
              dataSource === 'supabase'
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-sky-500/15 text-sky-300'
            }`}
          >
            {dataSource === 'supabase' ? 'CLOUD' : 'LOCAL'}
          </span>
        </div>

        {/* Free LLM Coach Config */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 uppercase tracking-wider">
            <Sparkles className="w-4 h-4" />
            <span>Grounded AI Coach (Optional Free Tier)</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['groq', 'gemini', 'none'] as const).map((p) => (
              <button
                key={p}
                onClick={() => handleProviderChange(p)}
                className={`py-2 rounded-lg text-xs font-semibold border uppercase cursor-pointer ${
                  provider === p
                    ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                    : 'bg-[#0D111A] border-slate-800 text-slate-400'
                }`}
              >
                {p === 'none' ? 'Offline' : p}
              </button>
            ))}
          </div>

          {provider !== 'none' && (
            <>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Free API Key ({provider === 'groq' ? 'console.groq.com' : 'aistudio.google.com'})
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={provider === 'groq' ? 'gsk_...' : 'AIza...'}
                  className="w-full rounded-lg bg-[#0B0E14] border border-slate-800 px-3 py-2 text-xs font-mono-chess text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Stored only in your browser. All generated explanations are cached so you never spend quota twice on the same position.
                </p>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Model</label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded-lg bg-[#0B0E14] border border-slate-800 px-3 py-2 text-xs font-mono-chess text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-800">
          <button
            onClick={() => {
              if (window.confirm('Reset all local FSRS review progress?')) {
                onResetProgress();
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset Local Progress</span>
          </button>

          <button
            onClick={() => {
              onSaveAI({ provider, apiKey: apiKey.trim(), model: model.trim() });
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
