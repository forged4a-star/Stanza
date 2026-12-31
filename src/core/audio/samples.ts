/**
 * Recorded guitars and bass. The recordings are loaded once (audio/instruments.ts);
 * from then on every note is played from the nearest one, moved to exact pitch.
 */
export type Sampled = 'acoustic' | 'electric' | 'bass';
export const SAMPLED: Sampled[] = ['acoustic', 'electric', 'bass'];
export const isSampled = (x: string): x is Sampled => (SAMPLED as string[]).includes(x);

export interface RecordedNote {
  midi: number;
  data: Float32Array;
}
interface Bank {
  sr: number;
  notes: RecordedNote[];
}
const banks = new Map<Sampled, Bank>();
export const setBank = (kind: Sampled, bank: Bank | null) => void (bank ? banks.set(kind, bank) : banks.delete(kind));
export const hasBank = (kind: string) => banks.has(kind as Sampled);
/** For caches of rendered notes: a sound made before its recording was loaded isn't reused after. */
export const soundKey = (kind: string) => (hasBank(kind) ? `${kind}*` : kind);

/** Generated sounds are brought to one peak. The recordings already match each other by ear-level loudness, which a peak would undo. In place. */
export function evenOut(kind: string, x: Float32Array, peak: number): Float32Array {
  if (hasBank(kind)) return x;
  let m = 1e-9;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  return x;
}

/**
 * One note, `dur` seconds and a short fade. Null until the recording is loaded.
 * Notes between recordings are moved with a four-point curve: on these recordings
 * its error is 68 dB down or better, and it is quick enough for a phone.
 */
export function renderSample(kind: Sampled, midi: number, dur: number, sr: number, gain = 1): Float32Array | null {
  const bank = banks.get(kind);
  if (!bank) return null;
  const from = bank.notes.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
  const step = (2 ** ((midi - from.midi) / 12) * bank.sr) / sr;
  const s = from.data;
  const tail = Math.floor(sr * 0.12);
  const len = Math.max(1, Math.min(Math.floor(sr * dur) + tail, Math.floor((s.length - 4) / step)));
  let out: Float32Array;
  if (step === 1) {
    out = s.slice(0, len);
    if (gain !== 1) for (let i = 0; i < len; i++) out[i] *= gain;
  } else {
    out = new Float32Array(len);
    let at = 1;
    for (let i = 0; i < len; i++) {
      const n = at | 0;
      const x = at - n;
      const a = s[n - 1];
      const b = s[n];
      const c = s[n + 1];
      const d = s[n + 2];
      out[i] = gain * ((((0.5 * (d - a) + 1.5 * (b - c)) * x + (a - 2.5 * b + 2 * c - 0.5 * d)) * x + 0.5 * (c - a)) * x + b);
      at += step;
    }
  }
  const fade = Math.min(tail, len);
  for (let i = 0; i < fade; i++) out[len - 1 - i] *= i / fade;
  const rise = Math.min(len, Math.floor(sr * 0.001));
  for (let i = 0; i < rise; i++) out[i] *= i / rise;
  return out;
}
