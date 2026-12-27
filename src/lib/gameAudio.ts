// Lightweight Web Audio API sound effects for campus mini games.
// Never throws on restricted/muted browsers and respects user preference.

const MUTE_KEY = 'stai_minigame_muted_v1';

let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedCtx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      sharedCtx = new AC();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function isGameSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setGameSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function playTone(
  freq: number,
  duration = 0.09,
  type: OscillatorType = 'sine',
  gainPeak = 0.08
): void {
  if (isGameSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  } catch {
    // ignore audio playback errors
  }
}

export const gameSfx = {
  click: () => playTone(520, 0.05, 'triangle', 0.05),
  score: () => {
    playTone(587.33, 0.07, 'sine', 0.07);
    setTimeout(() => playTone(880, 0.1, 'sine', 0.07), 55);
  },
  win: () => {
    playTone(523.25, 0.09, 'triangle', 0.08);
    setTimeout(() => playTone(659.25, 0.09, 'triangle', 0.08), 80);
    setTimeout(() => playTone(783.99, 0.12, 'triangle', 0.08), 160);
    setTimeout(() => playTone(1046.5, 0.18, 'triangle', 0.08), 250);
  },
  fail: () => {
    playTone(260, 0.12, 'sawtooth', 0.05);
    setTimeout(() => playTone(190, 0.18, 'sawtooth', 0.05), 110);
  },
  flip: () => playTone(440, 0.05, 'sine', 0.05),
};
