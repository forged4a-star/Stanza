/** The loop grid (8 scale notes and 3 drums over 16 eighth notes), and turning a loop or something you played into a melody. */
import { T } from './theory';

export interface Grid {
  /** rows 0 (lowest) to 7, 16 characters each: x plays, . rests */
  g: string[];
  /** kick, snare, hat */
  d: string[];
  bpm: number;
  /** late off-beats, 0 to 60 percent */
  swing: number;
}
export interface MelodyNote {
  pitch: number;
  /** sixteenths */
  start: number;
  length: number;
}
export interface PlayedNote {
  t: number;
  m: number;
  dur: number;
}

export const STEPS = 16;
const BEAT = ['x...x...x...x...', '..x...x...x...x.', 'xxxxxxxxxxxxxxxx'];
export const GRID_PRESETS = [
  { name: 'First steps', scale: 'major', a: '0.2.4.2.5.4.2.1.', b: '................', bpm: 96 },
  { name: 'Pentatonic drift', scale: 'majpent', a: '0.12.4.3.2.1.0..', b: '4.......5.......', bpm: 88 },
  { name: 'Blues riff', scale: 'blues', a: '0.0.1.2345..4.0.', b: '................', bpm: 104 },
  { name: 'Rolling arpeggio', scale: 'minor', a: '0247420.0357530.', b: '................', bpm: 120 },
  { name: 'Dorian groove', scale: 'dorian', a: '0..02.4.5.4.2.0.', b: '................', bpm: 108 },
  { name: 'Lydian lift', scale: 'lydian', a: '0.4.3.4.6.4.7...', b: '................', bpm: 92 },
];

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
export const freshGrid = (p = GRID_PRESETS[0]): Grid => ({
  g: range(8).map((r) => range(STEPS).map((i) => (p.a[i] === String(r) || p.b[i] === String(r) ? 'x' : '.')).join('')),
  d: [...BEAT],
  bpm: p.bpm,
  swing: 0,
});
export const clearGrid = (x: Grid): Grid => ({ ...x, g: Array(8).fill('.'.repeat(STEPS)), d: Array(3).fill('.'.repeat(STEPS)) });

export function setCell(x: Grid, part: 'g' | 'd', row: number, i: number, on: boolean): Grid {
  return { ...x, [part]: x[part].map((r, k) => (k === row ? r.slice(0, i) + (on ? 'x' : '.') + r.slice(i + 1) : r)) };
}

export function cleanGrid(raw: unknown): Grid {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Grid>;
  const rows = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every((x) => typeof x === 'string' && /^[x.]{16}$/.test(x));
  if (!rows(r.g, 8) || !rows(r.d, 3)) return freshGrid();
  const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : or);
  return { g: r.g!, d: r.d!, bpm: num(r.bpm, 40, 220, 96), swing: num(r.swing, 0, 60, 0) };
}

/** The note a row plays: up the scale from its root, near middle C. */
export function rowMidi(row: number, rootPc: number, scaleId: string): number {
  const degs = T.scale(scaleId).degs;
  const root = T.bestRoot(rootPc, degs);
  const low = { ...root, o: T.pc(root) > 8 ? 3 : 4 };
  return T.midi(T.add(low, degs[row % degs.length])) + 12 * Math.floor(row / degs.length);
}

/** A new tune over the same scale: mostly steps, a few leaps, home near the end. */
export function surprise(x: Grid, scaleSize: number, rnd: () => number = Math.random): Grid {
  const pick = <V,>(a: V[]) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
  const g = range(8).map(() => Array(STEPS).fill('.') as string[]);
  let p = pick([0, 2, 4]);
  for (let i = 0; i < STEPS - 1; i++) {
    if (i % 4 && rnd() < (i % 2 ? 0.62 : 0.3)) continue;
    p = Math.max(0, Math.min(7, p + (rnd() < 0.75 ? pick([-1, 1, 1, -1, 2]) : pick([-3, 3, 2, -2]))));
    if (i === 14 || (i === 8 && rnd() < 0.3)) p = p > 4 && scaleSize <= 7 ? scaleSize : 0;
    if (p > 7) p = 0;
    g[p][i] = 'x';
  }
  const kick = range(STEPS).map((i) => (i % 8 === 0 || (i % 2 === 0 && rnd() < 0.3) || rnd() < 0.1 ? 'x' : '.')).join('');
  return { ...x, g: g.map((r) => r.join('')), d: [kick, BEAT[1], pick([BEAT[2], 'x.x.x.x.x.x.x.x.', 'x.xxx.xxx.xxx.xx'])] };
}

export function gridToMelody(x: Grid, rootPc: number, scaleId: string): MelodyNote[] {
  const out: MelodyNote[] = [];
  for (let i = 0; i < STEPS; i++)
    for (let r = 7; r >= 0; r--)
      if (x.g[r][i] === 'x') {
        out.push({ pitch: rowMidi(r, rootPc, scaleId), start: i * 2, length: 2 });
        break;
      }
  return out;
}

/** Notes played on the piano, snapped to sixteenths. A melody is one note at a time, so the top one of a chord is kept. */
export function eventsToMelody(ev: PlayedNote[], step: number): MelodyNote[] {
  if (!ev.length) return [];
  const t0 = Math.min(...ev.map((e) => e.t));
  const at = new Map<number, MelodyNote>();
  for (const e of ev) {
    const start = Math.round((e.t - t0) / step);
    const old = at.get(start);
    if (!old || e.m > old.pitch) at.set(start, { pitch: e.m, start, length: Math.max(1, Math.round(e.dur / step)) });
  }
  const out = [...at.values()].sort((a, b) => a.start - b.start);
  out.forEach((n, i) => {
    if (out[i + 1]) n.length = Math.min(n.length, out[i + 1].start - n.start);
  });
  return out;
}
