/**
 * Small offline synthesiser: renders one note to PCM. The guitars play from
 * recordings once those are loaded (samples.ts); everything else is generated.
 */
import { renderSample } from './samples';
import { midiToFreq } from '../music/theory';

export type Instrument = 'piano' | 'epiano' | 'acoustic' | 'electric' | 'organ' | 'strings' | 'pad';
export const INSTRUMENTS: { id: Instrument; label: string }[] = [
  { id: 'piano', label: 'Piano' },
  { id: 'epiano', label: 'Electric piano' },
  { id: 'acoustic', label: 'Acoustic' },
  { id: 'electric', label: 'Electric guitar' },
  { id: 'organ', label: 'Organ' },
  { id: 'strings', label: 'Strings' },
  { id: 'pad', label: 'Pad' },
];

/** Deterministic noise so renders are repeatable (and testable). */
function noise(seed: number) {
  let s = seed | 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 4294967296) * 2 - 1;
  };
}

function piano(f: number, dur: number, sr: number, vel: number): Float32Array {
  const len = Math.floor(sr * (dur + 0.25));
  const out = new Float32Array(len);
  const decayBase = 1.1 + f / 600;
  for (let h = 1; h <= 10; h++) {
    const fh = f * h * (1 + 0.0004 * h * h); // slight string stiffness
    if (fh > sr / 2.2) break;
    const amp = (vel * 0.32) / Math.pow(h, 1.35);
    const decay = Math.exp(-(decayBase * (1 + h * 0.35)) / sr);
    // rotating phasor: no sin/exp per sample
    const w = (2 * Math.PI * fh) / sr;
    const cw = Math.cos(w);
    const sw = Math.sin(w);
    let re = 1;
    let im = 0;
    let g = amp;
    for (let i = 0; i < len; i++) {
      out[i] += g * im;
      const nre = re * cw - im * sw;
      im = re * sw + im * cw;
      re = nre;
      g *= decay;
    }
  }
  envelope(out, sr, 0.004, dur, 0.2);
  return out;
}

/** Karplus–Strong plucked string. */
function pluck(f: number, dur: number, sr: number, vel: number, bright: number, sustain: number, seed: number): Float32Array {
  const len = Math.floor(sr * (dur + 0.3));
  const out = new Float32Array(len);
  // averaging two neighbours delays the string by half a sample; without that the high notes were 10 cents out
  const period = sr / f - 0.5;
  const n = Math.max(2, Math.floor(period));
  const frac = period - n;
  const buf = new Float32Array(n + 1);
  const rnd = noise(seed);
  // initial excitation: noise, low-passed by `bright`
  let prev = 0;
  for (let i = 0; i <= n; i++) {
    const v = rnd();
    prev = prev + bright * (v - prev);
    buf[i] = prev;
  }
  let idx = 0;
  let last = 0;
  for (let i = 0; i < len; i++) {
    // buf[idx] is n + 1 samples old, the next one n
    const a = buf[idx];
    const b = buf[(idx + 1) % (n + 1)];
    const y = b * (1 - frac) + a * frac;
    out[i] = y;
    buf[idx] = sustain * 0.5 * (y + last);
    last = y;
    idx = (idx + 1) % (n + 1);
  }
  // normalise the pluck's level
  let peak = 1e-9;
  for (let i = 0; i < Math.min(len, sr * 0.05); i++) peak = Math.max(peak, Math.abs(out[i]));
  const g = (vel * 0.35) / peak;
  for (let i = 0; i < len; i++) out[i] *= g;
  envelope(out, sr, 0.001, dur, 0.12);
  return out;
}

function pad(f: number, dur: number, sr: number, vel: number): Float32Array {
  const len = Math.floor(sr * (dur + 0.6));
  const out = new Float32Array(len);
  for (const detune of [-0.07, 0, 0.07]) {
    const fd = f * Math.pow(2, detune / 12);
    for (let h = 1; h <= 9; h++) {
      if (fd * h > sr / 2.2) break;
      const amp = (vel * 0.1) / h / Math.pow(h, 0.5);
      const w = (2 * Math.PI * fd * h) / sr;
      const ph = h * 1.7 + detune * 10;
      // rotating phasor: one multiply-add per sample instead of a sin() call
      const cw = Math.cos(w);
      const sw = Math.sin(w);
      let re = Math.cos(ph);
      let im = Math.sin(ph);
      for (let i = 0; i < len; i++) {
        out[i] += amp * im;
        const nre = re * cw - im * sw;
        im = re * sw + im * cw;
        re = nre;
      }
    }
  }
  // gentle one-pole low-pass for warmth
  let y = 0;
  const a = Math.min(1, (2 * Math.PI * 1800) / sr);
  for (let i = 0; i < len; i++) {
    y += a * (out[i] - y);
    out[i] = y;
  }
  envelope(out, sr, 0.25, dur, 0.5);
  return out;
}

function epiano(f: number, dur: number, sr: number, vel: number): Float32Array {
  const len = Math.floor(sr * (dur + 0.25));
  const out = new Float32Array(len);
  const w = (2 * Math.PI * f) / sr;
  const bell = f * 7 < sr / 2.2 ? 0.22 : 0;
  // a bell-like tine that mellows as it rings, with a slow wobble in its loudness
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const idx = 1.5 * Math.exp(-t * 3.2) + 0.12;
    out[i] = vel * 0.4 * Math.exp(-t * 1.25) * (Math.sin(w * i + idx * Math.sin(w * i)) + bell * Math.exp(-t * 9) * Math.sin(w * 7 * i)) * (1 + 0.1 * Math.sin(2 * Math.PI * 5 * t));
  }
  envelope(out, sr, 0.003, dur, 0.2);
  return out;
}

/** What a steady sound is made of: [times the note's pitch, loudness]. */
const PARTIALS: Partial<Record<Instrument, [number, number][]>> = {
  organ: [[0.5, 0.5], [1, 1], [2, 0.6], [3, 0.3], [4, 0.2]],
  strings: [1, 2, 3, 4, 5, 6, 7, 8].map((h) => [h, 1 / Math.pow(h, 1.3)] as [number, number]),
  pad: [1, 2, 3, 4, 5, 6].map((h) => [h, 1 / Math.pow(h, 1.9)] as [number, number]),
};
/** Sounds that last as long as the key is held. */
export const isSteady = (inst: Instrument) => inst in PARTIALS;

/** Add a sine, without a sin() call per sample. */
function addSine(out: Float32Array, w: number, phase: number, amp: number) {
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  let re = Math.cos(phase);
  let im = Math.sin(phase);
  for (let i = 0; i < out.length; i++) {
    out[i] += amp * im;
    const nre = re * cw - im * sw;
    im = re * sw + im * cw;
    re = nre;
  }
}

/** Steady tones; strings are two players a touch apart, which gives the shimmer. */
function steady(inst: Instrument, f: number, len: number, sr: number, vel: number, cycle?: number): Float32Array {
  const out = new Float32Array(len);
  for (const det of inst === 'organ' ? [0] : [-2.6, 2.6])
    for (const [mul, amp] of PARTIALS[inst]!) {
      let hz = f * mul * 2 ** (det / 1200);
      // in a loop every tone fits a whole number of times, so the join can't be heard
      if (cycle) hz = Math.max(1, Math.round((hz * cycle) / sr)) * (sr / cycle);
      if (hz < sr / 2.2) addSine(out, (2 * Math.PI * hz) / sr, mul * 1.7 + det, amp * vel * 0.2);
    }
  return out;
}

/** A seamless loop of a steady sound (4 seconds, so it stays in tune to a few hundredths of a semitone). */
export function steadyLoop(inst: Instrument, midi: number, sr: number): Float32Array {
  const len = Math.floor(sr * 4);
  return steady(inst, midiToFreq(midi), len, sr, 0.8, len);
}

/** attack, hold until `dur`, release over `rel` seconds */
function envelope(x: Float32Array, sr: number, att: number, dur: number, rel: number) {
  const a = Math.max(1, Math.floor(att * sr));
  const relStart = Math.floor(dur * sr);
  const r = Math.max(1, Math.floor(rel * sr));
  for (let i = 0; i < x.length; i++) {
    let g = 1;
    if (i < a) g = i / a;
    if (i >= relStart) g *= Math.max(0, 1 - (i - relStart) / r);
    x[i] *= g;
  }
}

export function renderNote(inst: Instrument, midi: number, dur: number, sr: number, vel = 0.8): Float32Array {
  const f = midiToFreq(midi);
  if (inst === 'acoustic' || inst === 'electric') {
    const x = renderSample(inst, midi, dur, sr, vel / 0.8);
    if (x) return x;
  }
  switch (inst) {
    case 'piano':
      return piano(f, dur, sr, vel);
    case 'epiano':
      return epiano(f, dur, sr, vel);
    case 'organ':
    case 'strings': {
      const x = steady(inst, f, Math.floor(sr * (dur + 0.4)), sr, vel);
      envelope(x, sr, inst === 'organ' ? 0.012 : 0.13, dur, inst === 'organ' ? 0.06 : 0.35);
      return x;
    }
    case 'acoustic':
      return pluck(f, dur, sr, vel, 0.55, 0.996, midi * 7919);
    case 'electric': {
      const x = pluck(f, dur, sr, vel, 0.8, 0.9985, midi * 104729);
      // soft clip for a little grit
      for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 2.4) * 0.42;
      return x;
    }
    case 'pad':
      return pad(f, dur, sr, vel);
  }
}

/** Metronome tick: short sine burst; accent on beat one. */
export function renderClick(sr: number, accent: boolean): Float32Array {
  const len = Math.floor(sr * 0.05);
  const out = new Float32Array(len);
  const f = accent ? 1760 : 1200;
  for (let i = 0; i < len; i++) out[i] = (accent ? 0.5 : 0.35) * Math.sin((2 * Math.PI * f * i) / sr) * Math.exp((-i / sr) * 90);
  return out;
}

/** Average BPM from tap times (ms); ignores taps after a long pause. */
export function tapTempo(times: number[]): number | null {
  const recent: number[] = [];
  for (let i = times.length - 1; i > 0 && recent.length < 8; i--) {
    const d = times[i] - times[i - 1];
    if (d > 2000 || d < 200) break;
    recent.push(d);
  }
  if (recent.length < 2) return null;
  const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
  return Math.round(60000 / avg);
}
