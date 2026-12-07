/**
 * Sing-along Coach scoring: how close a sung pitch track is to the drawn
 * melody (or, with no melody, to the song's key). Octaves are forgiven, the
 * edges of each note are ignored (singers slide in and out), short gaps in
 * the voice are not counted as misses, and a singer who comes in a little
 * early or late is lined up before scoring.
 */
import type { SectionWithLines } from '../model';
import { segmentNotes, type PitchFrame } from '../dsp/pitch';
import { midiToFreq, parseKey, scalePcs } from '../music/theory';

export type Frame = Pick<PitchFrame, 'time' | 'freq'>;

export interface Target {
  midi: number;
  /** seconds from the start of the part */
  start: number;
  end: number;
  /** index of the line in the part, or -1 when the note is not linked to a word */
  line: number;
  lineId: string | null;
  syl: number | null;
}

export type Band = 'green' | 'amber' | 'red' | 'missed';

export interface NoteScore extends Target {
  index: number;
  /** median cents off (octave-folded); 0 when missed */
  centsAvg: number;
  /** share of the note the voice was heard, 0..1 */
  coverage: number;
  /** 0..100 */
  score: number;
  band: Band;
}

export interface RunResult {
  score: number;
  coverage: number;
  /** seconds the singer was shifted by to line up (positive: they came in late) */
  offset: number;
  notes: NoteScore[];
  lines: { line: number; score: number }[];
}

export const GREEN = 50;
export const AMBER = 100;
/** a note needs the voice heard for at least this share of it to count as sung */
const MIN_COVERAGE = 0.25;
/** this share of each end of a note is ignored */
const EDGE = 0.12;

/** cents from `midi` to `hz`, folded into -600..600 so octave errors are forgiven */
export function centsOff(hz: number, midi: number): number {
  const c = 1200 * Math.log2(hz / midiToFreq(midi));
  const f = (((c + 600) % 1200) + 1200) % 1200 - 600;
  return f === -600 ? 600 : f;
}

export const bandFor = (cents: number): Exclude<Band, 'missed'> => (Math.abs(cents) <= GREEN ? 'green' : Math.abs(cents) <= AMBER ? 'amber' : 'red');
const frameScore = (cents: number) => (Math.abs(cents) <= GREEN ? 1 : Math.abs(cents) <= AMBER ? 0.5 : 0);

/** the part's drawn melody as timed targets (a sixteenth = a quarter of a beat) */
export function melodyTargets(section: SectionWithLines, bpm: number): Target[] {
  const step = 60 / Math.max(20, bpm) / 4;
  return [...section.melody]
    .sort((a, b) => a.start - b.start || b.pitch - a.pitch)
    .map((n) => ({ midi: n.pitch, start: n.start * step, end: (n.start + n.length) * step, line: n.lineId ? section.lines.findIndex((l) => l.id === n.lineId) : -1, lineId: n.lineId ?? null, syl: n.syl ?? null }));
}

/** pitch classes of a key such as "C" or "A minor"; null when there is no key */
export function keyTargets(keyName: string | null | undefined): number[] | null {
  const k = parseKey(keyName?.replace(/\s*minor$/i, 'm').replace(/\s*major$/i, ''));
  return k ? scalePcs(k) : null;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
}

/** first index with time >= t (frames sorted by time) */
function lowerBound(frames: Frame[], t: number): number {
  let lo = 0;
  let hi = frames.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].time < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function scoreAt(frames: Frame[], targets: Target[], offset: number): RunResult {
  const notes: NoteScore[] = [];
  let voicedAll = 0;
  let framesAll = 0;
  targets.forEach((tg, index) => {
    const len = tg.end - tg.start;
    const a = tg.start + len * EDGE + offset;
    const b = tg.end - len * EDGE + offset;
    let n = 0;
    const cents: number[] = [];
    let sum = 0;
    for (let i = lowerBound(frames, a); i < frames.length && frames[i].time < b; i++) {
      n++;
      if (frames[i].freq > 0) {
        const c = centsOff(frames[i].freq, tg.midi);
        cents.push(c);
        sum += frameScore(c);
      }
    }
    framesAll += n;
    voicedAll += cents.length;
    const coverage = n ? cents.length / n : 0;
    if (coverage < MIN_COVERAGE) notes.push({ ...tg, index, centsAvg: 0, coverage, score: 0, band: 'missed' });
    else {
      const centsAvg = median(cents);
      notes.push({ ...tg, index, centsAvg, coverage, score: (100 * sum) / cents.length, band: bandFor(centsAvg) });
    }
  });
  const weighted = (ns: NoteScore[]) => {
    const total = ns.reduce((s, x) => s + (x.end - x.start), 0);
    return total ? ns.reduce((s, x) => s + x.score * (x.end - x.start), 0) / total : 0;
  };
  const lineIds = [...new Set(notes.map((x) => x.line))].sort((x, y) => x - y);
  return {
    score: Math.round(weighted(notes)),
    coverage: framesAll ? voicedAll / framesAll : 0,
    offset,
    notes,
    lines: lineIds.map((line) => ({ line, score: Math.round(weighted(notes.filter((x) => x.line === line))) })),
  };
}

/** score a sung take against the targets, lining the singer up within ±`search` seconds */
export function scoreRun(frames: Frame[], targets: Target[], opts: { search?: number } = {}): RunResult {
  const sorted = [...frames].sort((a, b) => a.time - b.time);
  const search = opts.search ?? 0.4;
  let best = scoreAt(sorted, targets, 0);
  let bestRaw = best.notes.reduce((s, x) => s + x.score * (x.end - x.start), 0);
  for (let o = -search; o <= search + 1e-9; o += 0.02) {
    const r = scoreAt(sorted, targets, Math.round(o * 100) / 100);
    const raw = r.notes.reduce((s, x) => s + x.score * (x.end - x.start), 0);
    // prefer the smallest shift when two line up equally well
    if (raw > bestRaw + 1e-6 || (Math.abs(raw - bestRaw) <= 1e-6 && Math.abs(r.offset) < Math.abs(best.offset))) {
      best = r;
      bestRaw = raw;
    }
  }
  return best;
}

/** with no melody: is each held note in the key, and in tune with that note? */
export function scoreKeyRun(frames: Frame[], pcs: number[]): RunResult {
  const track: PitchFrame[] = frames.map((f) => ({ time: f.time, freq: f.freq, confidence: f.freq > 0 ? 1 : 0, rms: f.freq > 0 ? 1 : 0 }));
  const events = segmentNotes(track, 0.12);
  const voiced = frames.filter((f) => f.freq > 0).length;
  const notes: NoteScore[] = events.map((e, index) => {
    const exact = e.pitch + e.cents / 100;
    const near = Math.round(exact);
    const inKey = pcs.includes(((near % 12) + 12) % 12);
    const cents = (exact - near) * 100;
    const score = inKey ? 100 * frameScore(cents) : 0;
    return { midi: near, start: e.start, end: e.start + e.duration, line: -1, lineId: null, syl: null, index, centsAvg: cents, coverage: 1, score, band: inKey ? bandFor(cents) : 'red' };
  });
  const total = notes.reduce((s, x) => s + (x.end - x.start), 0);
  return {
    score: total ? Math.round(notes.reduce((s, x) => s + x.score * (x.end - x.start), 0) / total) : 0,
    coverage: frames.length ? voiced / frames.length : 0,
    offset: 0,
    notes,
    lines: [],
  };
}

/** the `n` weakest sung notes, worst first (missed notes are left out: there is nothing to say about their pitch) */
export function weakest(r: RunResult, n: number): NoteScore[] {
  return r.notes
    .filter((x) => x.band !== 'missed' && x.score < 100)
    .sort((a, b) => a.score - b.score || Math.abs(b.centsAvg) - Math.abs(a.centsAvg))
    .slice(0, n);
}

const FRACTIONS: [number, string][] = [
  [0.25, 'a quarter of a step'],
  [1 / 3, 'a third of a step'],
  [0.5, 'half a step'],
  [2 / 3, 'two-thirds of a step'],
  [0.75, 'three-quarters of a step'],
  [1, 'a whole step'],
];

/** "about a third of a step flat" (a step here is one piano key) */
export function describeMiss(cents: number): string {
  const s = Math.abs(cents) / 100;
  if (s < 0.15) return 'right on it';
  const dir = cents < 0 ? 'flat' : 'sharp';
  if (s > 1.25) return `more than a step ${dir}`;
  let best = FRACTIONS[0];
  for (const f of FRACTIONS) if (Math.abs(f[0] - s) < Math.abs(best[0] - s)) best = f;
  return `about ${best[1]} ${dir}`;
}

/** for a live readout: the sung note's cents from the target, and its band */
export function liveReading(hz: number, midi: number): { cents: number; band: Exclude<Band, 'missed'> } | null {
  if (!(hz > 0)) return null;
  const cents = centsOff(hz, midi);
  return { cents, band: bandFor(cents) };
}

