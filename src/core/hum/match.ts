/**
 * Hum a tune and find where it came from. A hum is rarely in the right key, the right octave or the right
 * tempo, so none of those count: only the shape of the tune does. Both sides become a pitch ten times a
 * second with the silences taken out, and the hum is slid along the other one, stretching and squeezing up to
 * twice (dynamic time warping), in every key.
 */
import { pitchTrack } from '../dsp/pitch';
import { freqToMidi } from '../music/theory';

export const FPS = 10;
const RATE = 11025;
/** a wrong note can only cost this many half steps, so one slip doesn't lose the match */
const CAP = 3;
/** average half steps off, for "that's it" and "could be"; and how far ahead of the next song "that's it" must be */
export const STRONG = 0.36;
export const MAYBE = 0.55;
const AHEAD = 0.1;

export interface Contour {
  /** pitch as a MIDI number with a fraction; only where there is one */
  pitch: number[];
  /** when each was, in tenths of a second */
  at: number[];
}
export interface Match {
  /** average distance in half steps: 0 is note for note */
  cost: number;
  /** seconds into the target where it starts and ends */
  from: number;
  to: number;
}

/** Halving the rate by picking samples folds hiss into the tune; averaging first doesn't. */
export function downTo(x: Float32Array, sr: number, to = RATE): Float32Array {
  const step = sr / to;
  if (step <= 1) return x;
  const out = new Float32Array(Math.floor(x.length / step));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * step);
    const b = Math.max(a + 1, Math.floor((i + 1) * step));
    let s = 0;
    for (let k = a; k < b; k++) s += x[k];
    out[i] = s / (b - a);
  }
  return out;
}

export function contourOf(samples: Float32Array, sr: number): Contour {
  const rate = Math.min(sr, RATE);
  const x = downTo(samples, sr, rate);
  const track = pitchTrack(x, rate, { frame: Math.round(rate * 0.05), hop: Math.round(rate / FPS), minHz: 75, maxHz: 1000 });
  return fromTrack(track.map((f) => (f.freq > 0 && f.confidence > 0.75 ? freqToMidi(f.freq) : NaN)));
}

/** The same for a long recording, a few seconds at a time with a breath between, so nothing freezes. null when told to stop. */
export async function contourInSteps(samples: Float32Array, sr: number, { most = 240, go }: { most?: number; go: () => Promise<boolean> }): Promise<Contour | null> {
  const out: Contour = { pitch: [], at: [] };
  const len = 6 * sr;
  for (let k = 0; k * len < Math.min(samples.length, most * sr); k++) {
    if (!(await go())) return null;
    const c = contourOf(samples.subarray(k * len, (k + 1) * len), sr);
    c.pitch.forEach((p, i) => (out.pitch.push(p), out.at.push(c.at[i] + k * 6 * FPS)));
  }
  return out;
}

/** A lone jump of an octave or more is the tracker slipping, not the singer. */
function fromTrack(raw: number[]): Contour {
  const out: Contour = { pitch: [], at: [] };
  raw.forEach((v, i) => {
    if (Number.isNaN(v)) return;
    const near = [raw[i - 1], v, raw[i + 1]].filter((x) => x !== undefined && !Number.isNaN(x)).sort((a, b) => a - b);
    // one voiced frame on its own is a breath or a knock
    if (near.length < 2) return;
    out.pitch.push(near.length === 3 ? near[1] : v);
    out.at.push(i);
  });
  return out;
}

/** A drawn melody, as it would sound at the song's tempo. Starts and lengths are in 16ths. */
export function contourOfNotes(notes: { pitch: number; start: number; length: number }[], bpm: number): Contour {
  const sixteenth = 15 / Math.max(30, bpm);
  const out: Contour = { pitch: [], at: [] };
  for (const n of [...notes].sort((a, b) => a.start - b.start)) {
    const from = Math.round(n.start * sixteenth * FPS);
    const to = Math.max(from + 1, Math.round((n.start + n.length) * sixteenth * FPS));
    for (let i = from; i < to; i++) if (!out.at.length || i > out.at[out.at.length - 1]) (out.pitch.push(n.pitch), out.at.push(i));
  }
  return out;
}

/** Is there enough of a tune to look for? Three seconds of voice that moves between a few notes. */
export function enough(q: Contour): 'ok' | 'short' | 'flat' {
  if (q.pitch.length < 25) return 'short';
  const sorted = [...q.pitch].sort((a, b) => a - b);
  const wide = sorted[Math.floor(sorted.length * 0.9)] - sorted[Math.floor(sorted.length * 0.1)];
  // notes held for at least a fifth of a second
  const held = new Set(q.pitch.filter((p, i) => i && Math.abs(p - q.pitch[i - 1]) < 0.5).map((p) => Math.round(p - q.pitch[0])));
  return wide < 1.5 || held.size < 3 ? 'flat' : 'ok';
}

const every2 = (c: Contour): Contour => ({ pitch: c.pitch.filter((_, i) => i % 2 === 0), at: c.at.filter((_, i) => i % 2 === 0) });
const HALVES = Array.from({ length: 12 }, (_, i) => i);

/**
 * Where in `target` the hum fits best, or null when the target is too short to hold it. A rough look at every
 * second step in twelve keys finds the place; a careful one around it, a little sharp and a little flat, scores it.
 */
export function findIn(q: Contour, target: Contour): Match | null {
  const rough = align(every2(q), every2(target), HALVES);
  if (!rough) return null;
  const a = Math.max(0, target.at.findIndex((x) => x >= rough.from * FPS) - 12);
  const z = target.at.findIndex((x) => x > rough.to * FPS);
  const near = { pitch: target.pitch.slice(a, z < 0 ? undefined : z + 12), at: target.at.slice(a, z < 0 ? undefined : z + 12) };
  return align(q, near, [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75].map((x) => x + rough.shift));
}

function align(q: Contour, target: Contour, shifts: number[]): (Match & { shift: number }) | null {
  const n = q.pitch.length;
  const m = target.pitch.length;
  if (!n || m < n / 2) return null;
  let best: (Match & { shift: number }) | null = null;
  // three rolling rows of the cost so far, how long the path is, and where in the target it began
  const cost = [0, 1, 2].map(() => new Float32Array(m));
  const from = [0, 1, 2].map(() => new Int32Array(m));
  for (const shift of shifts) {
    for (let i = 0; i < n; i++) {
      const [c, c1, c2] = [cost[i % 3], cost[(i + 2) % 3], cost[(i + 1) % 3]];
      const [f, f1, f2] = [from[i % 3], from[(i + 2) % 3], from[(i + 1) % 3]];
      const v = q.pitch[i] + shift;
      for (let j = 0; j < m; j++) {
        let d = Math.abs(v - target.pitch[j]) % 12;
        if (d > 6) d = 12 - d;
        if (d > CAP) d = CAP;
        if (i === 0) {
          c[j] = d;
          f[j] = j;
          continue;
        }
        let lo = Infinity;
        let st = -1;
        // one for one; skipping a tenth of a second in the target; or lingering, a step for two of the hum
        if (j >= 1 && c1[j - 1] + d < lo) (lo = c1[j - 1] + d), (st = f1[j - 1]);
        if (j >= 2 && c1[j - 2] + d + 0.1 < lo) (lo = c1[j - 2] + d + 0.1), (st = f1[j - 2]);
        if (i >= 2 && j >= 1 && c2[j - 1] + d * 2 + 0.1 < lo) (lo = c2[j - 1] + d * 2 + 0.1), (st = f2[j - 1]);
        c[j] = lo;
        f[j] = st;
      }
    }
    const last = cost[(n - 1) % 3];
    const began = from[(n - 1) % 3];
    for (let j = 0; j < m; j++) if (last[j] / n < (best?.cost ?? Infinity)) best = { cost: last[j] / n, from: target.at[began[j]] / FPS, to: target.at[j] / FPS, shift };
  }
  return best;
}

/** `next` is how close the best other song came: two songs that fit equally well are both only a maybe. */
export const sureness = (cost: number, next = Infinity): 'strong' | 'maybe' | null => (cost <= STRONG && next - cost >= AHEAD ? 'strong' : cost <= MAYBE ? 'maybe' : null);

/** A contour as short text, to keep: two characters for a pitch (in quarter tones), or dots for silence. */
export function pack(c: Contour): string {
  let s = '';
  let next = 0;
  c.pitch.forEach((p, i) => {
    const gap = c.at[i] - next;
    if (gap) s += `.${gap}.`;
    s += Math.max(36, Math.min(1295, Math.round(p * 4))).toString(36).padStart(2, '0');
    next = c.at[i] + 1;
  });
  return s;
}
export function unpack(s: string): Contour {
  const out: Contour = { pitch: [], at: [] };
  let at = 0;
  s.split('.').forEach((x, k) => {
    if (k % 2) at += Number(x);
    else for (let i = 0; i + 1 < x.length; i += 2) (out.pitch.push(parseInt(x.slice(i, i + 2), 36) / 4), out.at.push(at++));
  });
  return out;
}
