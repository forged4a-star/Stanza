/**
 * Render a band arrangement to plain audio (for playing and for saving as a
 * take). Chords go through the chord player's own mixer; drums and bass are
 * added sample by sample. A soft limiter keeps the peak at or under 0.98.
 */
import { renderChunk, type Chunk } from '../audio/mixdown';
import { renderNote, type Instrument } from '../audio/synth';
import type { Arrangement } from './arrange';
import { renderBass } from './bass';
import { renderDrum } from './drums';
import type { BandSettings } from './settings';

const TAIL = 1.5;
const noteCache = new Map<string, Float32Array>();

function noteSample(sr: number) {
  return (inst: Instrument, midi: number) => {
    const key = `${inst}:${midi}:${sr}`;
    let s = noteCache.get(key);
    if (!s) {
      if (noteCache.size > 64) noteCache.clear();
      s = renderNote(inst, midi, 2, sr);
      let m = 1e-9;
      for (let i = 0; i < s.length; i++) m = Math.max(m, Math.abs(s[i]));
      for (let i = 0; i < s.length; i++) s[i] /= m;
      noteCache.set(key, s);
    }
    return s;
  };
}

function addAt(out: Float32Array, data: Float32Array, off: number, gain: number, maxLen = data.length) {
  const n = Math.min(maxLen, data.length, out.length - off);
  for (let i = Math.max(0, -off); i < n; i++) out[off + i] += data[i] * gain;
}

/** the part [from, to) of the arrangement, or all of it */
export function bounce(a: Arrangement, sr: number, band: Pick<BandSettings, 'mute' | 'level'>, range: Chunk = { start: 0, end: a.length }): Float32Array {
  const out = new Float32Array(Math.max(1, Math.ceil((range.end - range.start + TAIL) * sr)));
  const inRange = (t: number) => t >= range.start - 1e-9 && t < range.end - 1e-9;
  const off = (t: number) => Math.round((t - range.start) * sr);

  if (!band.mute.chords && band.level.chords > 0) {
    const notes = a.chords.filter((n) => inRange(n.time));
    if (notes.length) {
      const mixed = renderChunk(notes, [], range, { sampleRate: sr, sample: noteSample(sr) });
      addAt(out, mixed, 0, band.level.chords);
    }
  }
  if (!band.mute.bass && band.level.bass > 0) {
    for (const b of a.bass) {
      if (!inRange(b.time)) continue;
      // each note stops (with a short fade) where it should, so notes never smear into each other
      const data = renderBass(b.midi, sr);
      const hold = Math.min(data.length, Math.round(b.dur * sr));
      const fade = Math.min(hold, Math.round(0.02 * sr));
      const o = off(b.time);
      const n = Math.min(hold, out.length - o);
      for (let i = 0; i < n; i++) out[o + i] += data[i] * b.gain * band.level.bass * (i > hold - fade ? (hold - i) / fade : 1);
    }
  }
  if (!band.mute.drums && band.level.drums > 0) {
    for (const d of a.drums) if (inRange(d.time)) addAt(out, renderDrum(d.kind, sr), off(d.time), d.gain * band.level.drums * 0.9);
  }

  // soft limit: untouched below 0.7, rolling smoothly toward 0.98 above it
  const knee = 0.7;
  const room = 0.98 - knee;
  for (let i = 0; i < out.length; i++) {
    const x = out[i];
    const ax = Math.abs(x);
    if (ax > knee) out[i] = Math.sign(x) * (knee + room * Math.tanh((ax - knee) / room));
  }
  return out;
}
