let audioCtx: AudioContext | null = null;
let muted = false;

export function setSoundMuted(isMuted: boolean) {
  muted = isMuted;
}

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, type: OscillatorType = 'sine', volume = 0.08, endFreq?: number) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export const sfx = {
  move: () => playTone(210, 0.055, 'triangle', 0.09, 130),
  capture: () => playTone(165, 0.09, 'sawtooth', 0.08, 85),
  success: () => {
    playTone(523.25, 0.11, 'sine', 0.07);
    setTimeout(() => playTone(659.25, 0.14, 'sine', 0.07), 85);
    setTimeout(() => playTone(783.99, 0.2, 'sine', 0.07), 170);
  },
  blunder: () => {
    playTone(190, 0.14, 'sawtooth', 0.07, 135);
    setTimeout(() => playTone(140, 0.22, 'sawtooth', 0.07, 100), 120);
  },
};
