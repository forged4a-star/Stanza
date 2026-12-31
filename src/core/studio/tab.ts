/** Guitar and bass tab, and drum grids, as short text a lesson can hold: drawn and played from the same line. */
import type { DrumName, Phrase, PhraseEvent } from './phrase';

export type Tuning = 'guitar' | 'bass' | 'dropd' | 'openg' | 'opene' | 'dadgad';
/** open strings from the thinnest (1) down */
const OPEN: Record<Tuning, number[]> = { guitar: [64, 59, 55, 50, 45, 40], bass: [43, 38, 33, 28], dropd: [64, 59, 55, 50, 45, 38], openg: [62, 59, 55, 50, 43, 38], opene: [64, 59, 56, 52, 47, 40], dadgad: [62, 57, 55, 50, 45, 38] };
export const STRINGS: Record<Tuning, string[]> = { guitar: ['e', 'B', 'G', 'D', 'A', 'E'], bass: ['G', 'D', 'A', 'E'], dropd: ['e', 'B', 'G', 'D', 'A', 'D'], openg: ['d', 'B', 'G', 'D', 'G', 'D'], opene: ['e', 'B', 'G♯', 'E', 'B', 'E'], dadgad: ['d', 'A', 'G', 'D', 'A', 'D'] };
export const TUNING_NAMES: Partial<Record<Tuning, string>> = { dropd: 'Drop D', openg: 'Open G', opene: 'Open E', dadgad: 'DADGAD' };

const BEATS: Record<string, number> = { w: 4, hd: 3, h: 2, qd: 1.5, q: 1, ed: 0.75, e: 0.5, t: 1 / 3, s: 0.25 };
/** what a letter after the fret means */
export const MARKS: Record<string, { sign: string; means: string; up?: number }> = {
  b: { sign: 'b', means: 'bend up a whole step', up: 2 },
  c: { sign: '½', means: 'bend up a half step', up: 1 },
  w: { sign: 'b1½', means: 'bend up a step and a half', up: 3 },
  d: { sign: 'r', means: 'start bent a whole step up, let it down' },
  h: { sign: 'h', means: 'hammer on' },
  p: { sign: 'p', means: 'pull off' },
  s: { sign: '/', means: 'slide into it' },
  v: { sign: '~', means: 'vibrato' },
  t: { sign: 't', means: 'tap with the picking hand' },
  o: { sign: '°', means: 'harmonic: touch the string, don’t press' },
};

export interface TabNote {
  /** 1 = thinnest */
  string: number;
  /** null = muted, a click with no pitch */
  fret: number | null;
  mark?: string;
}
export interface TabStep {
  notes: TabNote[];
  beats: number;
  label?: string;
}

/**
 * "3/5:q 3/7b:e | 6/x r:q 5/3+4/2:h=C" → bars of steps: string/fret, + for together, r for a rest,
 * :length (an eighth when left out), =words above it (_ for a space).
 */
export function parseTab(s: string): TabStep[][] {
  return s.split('|').map((bar) =>
    bar.trim().split(/\s+/).filter(Boolean).map((tok) => {
      const [, what, d = 'e', label] = /^([^:=]+)(?::(\w+))?(?:=(.+))?$/.exec(tok) ?? [];
      const beats = BEATS[d];
      if (!what || !beats) throw new Error(`Tab: ${tok}`);
      const notes = what === 'r' ? [] : what.split('+').map((n): TabNote => {
        const m = /^(\d)\/(\d+|x)([a-z])?$/.exec(n);
        if (!m || (m[3] && !MARKS[m[3]])) throw new Error(`Tab: ${tok}`);
        return { string: Number(m[1]), fret: m[2] === 'x' ? null : Number(m[2]), ...(m[3] && { mark: m[3] }) };
      });
      return { notes, beats, ...(label && { label: label.replace(/_/g, ' ') }) };
    })
  );
}

/** how far above the open string a touched note rings */
export const HARMONIC: Record<number, number> = { 12: 12, 7: 19, 5: 24 };
export const midiOf = (n: TabNote, on: Tuning = 'guitar') => (n.fret === null ? null : OPEN[on][n.string - 1] + (n.mark === 'o' ? HARMONIC[n.fret] ?? NaN : n.fret + (MARKS[n.mark ?? '']?.up ?? 0)));

export interface TabSpec {
  tab: string;
  on?: Tuning;
  /** a capo at this fret: the numbers count from it */
  capo?: number;
  /** seconds per beat */
  step?: number;
  /** a click on every beat */
  beat?: 1;
  /** a delay pedal: [beats between repeats, how many, how loud each is against the one before] */
  echo?: [number, number, number];
}

/** `i` counts the steps through every bar, to light up the one sounding. */
export function tabPhrase({ tab, on = 'guitar', capo = 0, step = 0.55, beat, echo }: TabSpec): Phrase {
  const ev: Phrase = [];
  let t = 0;
  let before: number | null = null;
  parseTab(tab).flat().forEach((x, i) => {
    const m = x.notes.map((n) => midiOf(n, on)).filter((n): n is number => n !== null);
    const dur = x.beats * step;
    const base = { dur: dur * 1.02, vel: 0.8, strum: m.length > 2 ? 0.012 : 0 };
    // a bent, slid or shaken string moves by itself; the others in the chord stay put
    const plain: number[] = [];
    x.notes.forEach((n) => {
      const midi = midiOf(n, on);
      if (midi === null) return;
      const how: Partial<PhraseEvent> | null =
        n.mark === 'b' ? { from: -2, over: Math.min(0.22, dur * 0.4) } : n.mark === 'c' ? { from: -1, over: Math.min(0.18, dur * 0.4) } : n.mark === 'w' ? { from: -3, over: Math.min(0.28, dur * 0.45) } : n.mark === 'd' ? { from: 2, over: Math.min(0.3, dur * 0.5) } : n.mark === 's' ? { from: before !== null && before > midi ? 2 : -2, over: 0.09 } : n.mark === 'v' ? { vib: true } : n.mark === 'h' || n.mark === 'p' || n.mark === 't' ? { vel: 0.66 } : null;
      if (how) ev.push({ t, m: [midi], ...base, ...how, i });
      else plain.push(midi);
      before = midi;
    });
    const dead = x.notes.filter((n) => n.fret === null).map((n) => OPEN[on][n.string - 1] + 12);
    if (dead.length) ev.push({ t, m: dead, dur: 0.03, vel: 0.62, strum: 0.004, dead: true, ...(!m.length && { i }) });
    if (plain.length || !m.length) ev.push({ t, m: plain, ...base, ...((plain.length || !dead.length) && { i }) });
    if (echo && m.length) for (let k = 1; k <= echo[1]; k++) ev.push({ t: t + k * echo[0] * step, m, dur, vel: 0.8 * echo[2] ** k });
    t += dur;
  });
  if (beat) for (let c = 0; c * step < t - 1e-6; c++) ev.push({ t: c * step, drum: c % 4 ? 'tick' : 'tick1', vel: 0.35 });
  if (capo) for (const e of ev) if (e.m) e.m = e.m.map((x) => x + capo);
  return ev.sort((a, b) => a.t - b.t);
}

export interface GrooveSpec {
  /** a row per sound: X loud, x normal, o a ghost note, . nothing */
  groove: Partial<Record<DrumName, string>>;
  /** a bass line under it, one word per cell ("E1 . . G1") */
  bass?: string;
  /** seconds per cell */
  step?: number;
  /** cells to a beat, and to a drawn line */
  per?: number;
  row?: number;
  /** how late every second cell is, as a share of one */
  swing?: number;
  /** times through */
  loop?: number;
}
export const ROW_NAMES: Record<DrumName, string> = { crash: 'Crash', ride: 'Ride', open: 'Open', tom: 'Tom', floor: 'Floor', hat: 'Hat', snare: 'Snare', kick: 'Kick', wood: 'Rim', tick: 'Click', tick1: 'One' };
const LOUD: Record<string, number> = { X: 1, x: 0.72, o: 0.26 };

export const grooveLength = (g: GrooveSpec) => Math.max(...Object.values(g.groove).map((r) => r.length), g.bass?.split(' ').length ?? 0);

export function groovePhrase(g: GrooveSpec, toMidi: (n: string) => number): Phrase {
  const { step = 0.15, swing = 0, loop = 2 } = g;
  const n = grooveLength(g);
  const bass = g.bass?.split(' ') ?? [];
  const at = (i: number) => (i + (i % 2 ? swing : 0)) * step;
  const ev: Phrase = [];
  for (let l = 0; l < loop; l++)
    for (let i = 0; i < n; i++) {
      const t = l * n * step + at(i);
      const note = bass[i] && bass[i] !== '.' ? bass[i] : null;
      let len = 1;
      while (note && i + len < n && bass[i + len] === '.' && len < 6) len++;
      // every cell is an event, so the column lights up as it passes
      ev.push({ t, m: note ? [toMidi(note)] : [], dur: len * step * 0.9, vel: 0.85, i });
      for (const [k, r] of Object.entries(g.groove)) if (LOUD[r[i]]) ev.push({ t, drum: k as DrumName, vel: LOUD[r[i]] * (k === 'hat' || k === 'ride' || k === 'open' || k === 'crash' ? 0.7 : 1) });
    }
  return ev.sort((a, b) => a.t - b.t);
}
