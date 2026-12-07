/**
 * When the background clips change. Cuts fall at each sung line, or every
 * bar or two of the beat. Quiet stretches avoid very short cuts. A word or line
 * at maximum intensity sets off a burst: a new clip every 3 frames until the
 * next word (at most a second). "Random" start points come from the
 * project's seed, so the preview and the export always agree.
 */
import { bandOf, intensityOf } from './intensity';
import { FPS, type VideoProject, type WordTiming } from './types';

export interface Cut {
  /** index into project.clips */
  clip: number;
  /** seconds of video time */
  start: number;
  end: number;
  /** where in the clip this cut starts */
  sourceStart: number;
  photoZoom: boolean;
}

/** mulberry32: small, fast, deterministic. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BURST_STEP = 3 / FPS; // 0.1 s
const BURST_MAX = 1.0;
const MIN_LOW_CUT = 1.5;
const EPS = 1e-9;

export function planCuts(p: VideoProject, duration: number, timings: WordTiming[]): Cut[] {
  const usable = p.clips.map((c, i) => ({ c, i })).filter(({ c }) => !c.missing);
  if (!usable.length || duration <= 0) return [];

  const words = [...timings].sort((a, b) => a.start - b.start);
  const lineStarts = new Map<string, number>();
  for (const w of words) if (!lineStarts.has(w.lineId) || w.start < lineStarts.get(w.lineId)!) lineStarts.set(w.lineId, w.start);
  const lineOrder = [...lineStarts.entries()].sort((a, b) => a[1] - b[1]);
  /** the line being sung at time t (or the first line before anything is sung) */
  const lineAt = (t: number) => {
    let id = lineOrder[0]?.[0];
    for (const [lid, s] of lineOrder) if (s <= t + EPS) id = lid;
    return id;
  };
  const bandAt = (t: number) => {
    const id = lineAt(t);
    return bandOf(id ? intensityOf(p, id) : 40);
  };

  // ---- main cut points
  let points: number[] = [0];
  if (p.cutMode === 'bars') {
    const step = (60 / (p.bpm ?? 90)) * 4 * p.barsPerCut;
    for (let t = p.beatOffset; t < duration - EPS; t += step) if (t > EPS) points.push(t);
  } else {
    for (const [, s] of lineOrder) if (s > EPS && s < duration - EPS) points.push(s);
  }
  points = [...new Set(points.map((x) => Math.round(x * 1e6) / 1e6))].sort((a, b) => a - b);
  // quiet stretches: no cut shorter than 1.5 s
  const kept: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = kept.length ? kept[kept.length - 1] : null;
    const t = points[i];
    if (a !== null && t - a < MIN_LOW_CUT && bandAt(a) === 'low') continue;
    kept.push(t);
  }
  const segs = kept.map((a, i) => ({ start: a, end: i + 1 < kept.length ? kept[i + 1] : duration }));

  // ---- bursts at max-intensity words and line starts
  const windows: { start: number; end: number }[] = [];
  words.forEach((w, i) => {
    const lineFirst = lineStarts.get(w.lineId) === w.start;
    const hot = bandOf(intensityOf(p, w.lineId, w.word)) === 'max' || (lineFirst && bandOf(intensityOf(p, w.lineId)) === 'max');
    if (!hot || w.start >= duration) return;
    const next = words.slice(i + 1).find((x) => x.start > w.start + EPS);
    const end = Math.min(w.start + BURST_MAX, next ? next.start : duration, duration);
    if (end - w.start > EPS) windows.push({ start: w.start, end });
  });
  windows.sort((a, b) => a.start - b.start);
  const bursts: { start: number; end: number }[] = [];
  for (const w of windows) {
    const last = bursts[bursts.length - 1];
    if (last && w.start <= last.end + EPS) last.end = Math.max(last.end, w.end);
    else bursts.push({ ...w });
  }

  // ---- pieces: main segments with burst windows cut out of them, bursts chopped into 0.1 s
  interface Piece {
    start: number;
    end: number;
    burst: boolean;
  }
  const pieces: Piece[] = [];
  for (const s of segs) {
    let t = s.start;
    for (const b of bursts) {
      if (b.end <= t + EPS || b.start >= s.end - EPS) continue;
      if (b.start > t + EPS) pieces.push({ start: t, end: b.start, burst: false });
      const bEnd = Math.min(b.end, s.end);
      for (let u = Math.max(t, b.start); u < bEnd - EPS; u += BURST_STEP) pieces.push({ start: u, end: Math.min(u + BURST_STEP, bEnd), burst: true });
      t = bEnd;
    }
    if (t < s.end - EPS) pieces.push({ start: t, end: s.end, burst: false });
  }

  // ---- clips: in order, cycling; pinned clips take their line; never the same clip twice in a row
  const pinnedAt = new Map<number, number>();
  for (const { c, i } of usable) {
    if (!c.pinnedLineId) continue;
    const s = lineStarts.get(c.pinnedLineId);
    if (s === undefined) continue;
    const piece = pieces.findIndex((x) => !x.burst && x.start <= s + EPS && s < x.end - EPS);
    if (piece >= 0) pinnedAt.set(piece, i);
  }
  const random = rng(p.seed);
  let cursor = 0;
  let prev = -1;
  const out: Cut[] = [];
  pieces.forEach((piece, k) => {
    let clip = pinnedAt.get(k);
    if (clip === undefined) {
      clip = usable[cursor % usable.length].i;
      cursor++;
      if (clip === prev && usable.length > 1) {
        clip = usable[cursor % usable.length].i;
        cursor++;
      }
    }
    const ref = p.clips[clip];
    const len = piece.end - piece.start;
    const r = random();
    const sourceStart = ref.kind === 'photo' ? 0 : Math.round(r * Math.max(0, ref.duration - len) * 1000) / 1000;
    out.push({ clip, start: round6(piece.start), end: round6(piece.end), sourceStart, photoZoom: ref.kind === 'photo' });
    prev = clip;
  });
  return out;
}

const round6 = (v: number) => Math.round(v * 1e6) / 1e6;
