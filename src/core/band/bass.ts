/** A bass line from a bar's chords: held roots (Low), root and fifth (Mid), pumping eighths (High). */
import { renderSample, soundKey } from '../audio/samples';
import { parseChord } from '../music/theory';
import type { Energy } from './grooves';

export interface BassNote {
  /** seconds from the start of the bar */
  time: number;
  midi: number;
  dur: number;
  gain: number;
}

/** the bass note of a chord, placed between E1 (28) and D#2 (39) */
function rootMidi(name: string): number | null {
  const c = parseChord(name);
  if (!c) return null;
  const pc = c.bass ?? c.root;
  return 28 + ((pc - 4 + 12) % 12);
}

export function bassLine(chords: string[], energy: Energy, barLen: number): BassNote[] {
  const out: BassNote[] = [];
  const n = chords.length;
  chords.forEach((name, i) => {
    const root = rootMidi(name);
    if (root == null) return;
    const start = (i * barLen) / n;
    const span = barLen / n;
    const r = Math.round(start * 1e6) / 1e6;
    if (energy === 'low') out.push({ time: r, midi: root, dur: span, gain: 0.8 });
    else if (energy === 'mid') {
      out.push({ time: r, midi: root, dur: span / 2, gain: 0.85 });
      out.push({ time: Math.round((start + span / 2) * 1e6) / 1e6, midi: root + 7, dur: span / 2, gain: 0.7 });
    } else {
      const eighths = Math.max(1, Math.round((8 * span) / barLen));
      for (let k = 0; k < eighths; k++) out.push({ time: Math.round((start + (k * span) / eighths) * 1e6) / 1e6, midi: k % 2 ? root + 12 : root, dur: (span / eighths) * 0.85, gain: k % 2 ? 0.6 : 0.85 });
    }
  });
  return out;
}

const cache = new Map<string, Float32Array>();

/** The recorded bass, or until it is loaded a round tone: a sine with a little second harmonic and a soft pluck */
export function renderBass(midi: number, sr: number): Float32Array {
  const key = `${soundKey('bass')}:${midi}:${sr}`;
  const hit = cache.get(key);
  if (hit) return hit;
  // a touch over the guitars, as a bass sits in a band
  const real = renderSample('bass', midi, 3.4, sr, 1.2);
  if (real) {
    if (cache.size > 48) cache.clear();
    cache.set(key, real);
    return real;
  }
  const f = 440 * 2 ** ((midi - 69) / 12);
  const x = new Float32Array(Math.floor(sr * 2.2));
  for (let i = 0; i < x.length; i++) {
    const t = i / sr;
    const env = Math.min(1, i / (sr * 0.004)) * Math.exp(-t * 1.6);
    x[i] = 0.7 * env * (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 6) + 0.12 * Math.sin(6 * Math.PI * f * t) * Math.exp(-t * 12));
  }
  cache.set(key, x);
  return x;
}
