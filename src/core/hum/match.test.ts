import { describe, expect, it } from 'vitest';
import { contourOf, contourOfNotes, enough, findIn, pack, sureness, unpack } from './match';

const rng = (seed: number) => () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) ^ Math.imul(seed ^ (seed >>> 13), 3266489917)), ((seed ^= seed >>> 16) >>> 0) / 4294967296);
/** a tune that walks around a scale, the way tunes do */
function tune(seed: number, n = 48) {
  const r = rng(seed * 7919 + 13);
  const scale = [0, 2, 4, 5, 7, 9, 11];
  let deg = Math.floor(r() * 7);
  let start = 0;
  return Array.from({ length: n }, () => {
    deg = Math.max(-3, Math.min(10, deg + Math.round((r() - 0.5) * 5)));
    const length = [2, 2, 4, 4, 6, 8][Math.floor(r() * 6)];
    const note = { pitch: 60 + Math.floor(deg / 7) * 12 + scale[((deg % 7) + 7) % 7], start, length: length - (r() < 0.2 ? 1 : 0) };
    start += length;
    return note;
  });
}
/** how a person hums it: another key, not quite in tune, their own tempo, sliding between notes */
function hum(notes: { pitch: number; start: number; length: number }[], seed: number, { shift = 0, bpm = 90, out = 0.35 } = {}, sr = 22050) {
  const r = rng(seed + 99);
  const s16 = 15 / bpm;
  const t0 = notes[0].start;
  const end = notes[notes.length - 1];
  const x = new Float32Array(Math.ceil((end.start + end.length - t0) * s16 * sr) + 2000);
  let phase = 0;
  let f = 0;
  for (const n of notes) {
    const want = n.pitch + shift + (r() - 0.5) * 2 * out;
    const a = Math.floor((n.start - t0) * s16 * sr);
    const b = Math.floor((n.start + n.length - t0) * s16 * sr);
    if (!f) f = want;
    for (let i = a; i < b; i++) {
      f += (want - f) * 0.0009;
      phase += (2 * Math.PI * 440 * 2 ** ((f + 0.2 * Math.sin((i / sr) * 34) - 69) / 12)) / sr;
      const env = Math.min(1, (i - a) / 600, (b - i) / 600);
      x[i] = env * (0.3 * Math.sin(phase) + 0.12 * Math.sin(2 * phase) + 0.05 * Math.sin(3 * phase)) + (r() - 0.5) * 0.02;
    }
  }
  return x;
}

describe('hum to find', () => {
  it('finds the right tune out of forty, hummed in another key and tempo, out of tune', () => {
    const songs = Array.from({ length: 40 }, (_, i) => tune(i + 1));
    const drawn = songs.map((s) => contourOfNotes(s, 100));
    const right: number[] = [];
    const wrong: number[] = [];
    let sure = 0;
    let fooled = 0;
    let first = 0;
    for (let k = 0; k < 40; k++) {
      const from = (k * 5) % 30;
      const q = contourOf(hum(songs[k].slice(from, from + 13), k, { shift: ((k * 7) % 19) - 12, bpm: 72 + ((k * 11) % 60) }), 22050);
      expect(enough(q)).toBe('ok');
      const ranked = drawn.map((d, i) => ({ i, ...findIn(q, d)! })).sort((a, b) => a.cost - b.cost);
      if (ranked[0].i === k) first++;
      right.push(ranked.find((x) => x.i === k)!.cost);
      const [w, w2] = ranked.filter((x) => x.i !== k);
      wrong.push(w.cost);
      if (sureness(right[k], w.cost) === 'strong') sure++;
      // the same hum when the song it came from isn't there
      if (sureness(w.cost, w2.cost) === 'strong') fooled++;
    }
    if (process.env.HUM) console.log('right', right.sort((a, b) => a - b).map((x) => x.toFixed(2)).join(' '), '\nbest wrong', wrong.sort((a, b) => a - b).map((x) => x.toFixed(2)).join(' '), { first, sure, fooled });
    expect(first).toBeGreaterThanOrEqual(38);
    expect(right.filter((c) => sureness(c)).length).toBeGreaterThanOrEqual(38);
    expect(sure).toBeGreaterThanOrEqual(30);
    expect(fooled).toBeLessThanOrEqual(3);
  }, 60000);
  it('finds it in a recording, and says when', () => {
    const s = tune(77, 40);
    const rec = contourOf(hum(s, 5, { bpm: 95 }, 44100), 44100);
    const q = contourOf(hum(s.slice(20, 32), 6, { shift: 5, bpm: 88 }), 22050);
    const m = findIn(q, rec)!;
    expect(sureness(m.cost)).toBe('strong');
    expect(Math.abs(m.from - s[20].start * (15 / 95))).toBeLessThan(0.8);
  });
  it('knows when there is nothing to go on', () => {
    expect(enough(contourOf(new Float32Array(22050 * 5), 22050))).toBe('short');
    expect(enough(contourOf(hum([{ pitch: 60, start: 0, length: 40 }], 1, { out: 0 }), 22050))).toBe('flat');
    expect(findIn(contourOfNotes(tune(1), 90), { pitch: [60], at: [0] })).toBeNull();
  });
  it('is kept as short text and comes back the same', () => {
    const c = contourOf(hum(tune(3, 20), 3), 22050);
    const back = unpack(pack(c));
    expect(back.at).toEqual(c.at);
    back.pitch.forEach((p, i) => expect(Math.abs(p - c.pitch[i])).toBeLessThanOrEqual(0.126));
    expect(unpack('')).toEqual({ pitch: [], at: [] });
    expect(pack(c).length).toBeLessThan(c.at.length * 3);
  });
});
