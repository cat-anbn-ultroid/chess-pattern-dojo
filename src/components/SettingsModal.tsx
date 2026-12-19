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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl castle-glass-strong p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-[#FFF7E6]">GhodaBKL.com Settings</h2>
            <p className="font-hand text-base text-[#D8CEBC]">
              Configure cloud sync & your free grounded AI chess coach
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#B8AE9A] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl bg-[#0A0E18]/85 border border-[#F3C669]/25 p-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Database className="w-4 h-4 text-[#F3C669]" />
            <div>
              <div className="text-xs font-extrabold text-[#FFF7E6]">Storage Backend</div>
              <div className="font-hand text-base text-[#D8CEBC] leading-tight">
                {dataSource === 'supabase'
                  ? 'Supabase Cloud Postgres (Synced)'
                  : isSupabaseConfigured
                    ? 'Supabase configured (fallback active)'
                    : 'Local Static CDN + Browser Storage'}
              </div>
            </div>
          </div>
          <span
            className={`text-[10px] font-mono-chess font-extrabold px-2.5 py-0.5 rounded-full border ${
              dataSource === 'supabase'
                ? 'bg-lime-500/20 border-lime-400/40 text-lime-300'
                : 'bg-[#F3C669]/15 border-[#F3C669]/40 text-[#F3C669]'
            }`}
          >
            {dataSource === 'supabase' ? 'CLOUD' : 'LOCAL'}
          </span>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-black text-[#F3C669] uppercase tracking-wider">
            <Sparkles className="w-4 h-4" />
            <span>Grounded AI Coach (Optional Free Tier)</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['groq', 'gemini', 'none'] as const).map((p) => (
              <button
                key={p}
                onClick={() => handleProviderChange(p)}
                className={`py-2 rounded-xl text-xs font-black border uppercase cursor-pointer transition-colors ${
                  provider === p
                    ? 'bg-[#F3C669]/20 border-[#F3C669]/70 text-[#F3C669]'
                    : 'bg-[#0A0E18]/80 border-[#F3C669]/15 text-[#B8AE9A] hover:text-white'
                }`}
              >
                {p === 'none' ? 'Offline' : p}
              </button>
            ))}
          </div>

          {provider !== 'none' && (
            <>
              <div>
                <label className="block text-xs font-extrabold text-[#E5DAC4] mb-1">
                  Free API Key ({provider === 'groq' ? 'console.groq.com' : 'aistudio.google.com'})
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={provider === 'groq' ? 'gsk_...' : 'AIza...'}
                  className="w-full rounded-xl bg-[#0A0E18] border border-[#F3C669]/25 px-3 py-2 text-xs font-mono-chess text-[#FFF7E6] focus:outline-none focus:border-[#F3C669]"
                />
                <p className="font-hand text-base text-[#B8AE9A] mt-1 leading-snug">
                  Stored only in your browser. All generated explanations are cached so you never spend quota twice on the same position.
                </p>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#E5DAC4] mb-1">Model</label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded-xl bg-[#0A0E18] border border-[#F3C669]/25 px-3 py-2 text-xs font-mono-chess text-[#FFF7E6] focus:outline-none focus:border-[#F3C669]"
                />
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[#F3C669]/20">
          <button
            onClick={() => {
              if (window.confirm('Reset all local FSRS review progress?')) {
                onResetProgress();
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-red-400 hover:text-red-300 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset Local Progress</span>
          </button>

          <button
            onClick={() => {
              onSaveAI({ provider, apiKey: apiKey.trim(), model: model.trim() });
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#E6B34B] to-[#F3C669] hover:brightness-110 text-[#121622] font-black text-xs tracking-wide cursor-pointer"
          >
            SAVE SETTINGS
          </button>
        </div>
      </div>
    </div>
  );
}
