/** A short piece of music as data: what the lessons, exercises and scale cards play. */
import type { Instrument } from '../audio/synth';
import { T, type Spelled } from './theory';

export type DrumName = 'kick' | 'snare' | 'hat' | 'open' | 'ride' | 'crash' | 'tom' | 'floor' | 'wood' | 'tick' | 'tick1';
export interface PhraseEvent {
  /** seconds from the start */
  t: number;
  m?: number[];
  dur?: number;
  vel?: number;
  /** seconds between the notes of a chord */
  strum?: number;
  drum?: DrumName;
  /** starts this many half steps away and moves to the note: a bend or a slide */
  from?: number;
  /** seconds that takes */
  over?: number;
  vib?: boolean;
  /** the sound that plays it, when a piece has more than one */
  as?: Instrument | 'bass';
  /** a string touched, not pressed: a short thud */
  dead?: boolean;
  /** which staff item this is, to light it up while it sounds */
  i?: number;
}
export type Phrase = PhraseEvent[];

type NoteLike = Spelled | string | number;
const toMidi = (n: NoteLike) => (typeof n === 'number' ? n : T.midi(typeof n === 'string' ? T.parse(n) : n));

export interface PhraseOptions {
  step?: number;
  dur?: number;
  /** how long the last one rings */
  last?: number;
  vel?: number;
  strum?: number;
  /** length of each, in steps */
  times?: number[];
}

/** Notes one after another; a list inside the list sounds together, null is a rest. */
export function phraseOf(groups: (NoteLike | NoteLike[] | null)[], { step = 0.45, dur, last = 1.4, vel, strum = 0, times }: PhraseOptions = {}): Phrase {
  let t = 0;
  return groups.map((g, i) => {
    const len = times ? times[i] * step : step;
    const e: PhraseEvent = { t, m: g === null ? [] : ([] as NoteLike[]).concat(g).map(toMidi), dur: dur || (i === groups.length - 1 ? Math.max(len, last) : len * 1.02), vel, strum, i };
    t += len;
    return e;
  });
}

export interface StaffItem {
  n?: (string | Spelled)[] | string | Spelled;
  d?: string;
  r?: number;
  bar?: number;
  end?: number;
  label?: string;
  len?: number;
  c?: string;
}
const BEATS: Record<string, number> = { w: 4, hd: 3, h: 2, qd: 1.5, q: 1, e: 0.5, t: 1 / 3 };

/** "C4+E4:q=label | r:q ||" → staff items */
export function parseLine(s: string): StaffItem[] {
  return s.split(/\s+/).map((tok) => {
    if (tok === '|') return { bar: 1 };
    if (tok === '||') return { end: 1 };
    const [a, label] = tok.split('=');
    const [n, d = 'q'] = a.split(':');
    return n === 'r' ? { r: 1, d, label, len: BEATS[d] } : { n: n.split('+'), d, label, len: BEATS[d] };
  });
}

const DRUMS: Record<string, [number, Partial<Record<DrumName, string>>, number?, number?]> = {
  '5/4': [0.24, { kick: 'x.....x...x.....x...', snare: '..x.x...x...x.x...x.', hat: 'xxxxxxxxxxxxxxxxxxxx' }],
  '7/8': [0.21, { kick: 'x......x......x......', snare: '..x.x....x.x....x.x..', hat: 'xxxxxxxxxxxxxxxxxxxxx' }],
  hemiola: [0.22, { kick: 'x..x..x.x.x.x..x..x.x.x.', hat: 'xxxxxxxxxxxxxxxxxxxxxxxx' }],
  '3:2': [0.2, { kick: 'x..x..x..x..x..x..x..x..', wood: 'x.x.x.x.x.x.x.x.x.x.x.x.' }],
  '4:3': [0.13, { kick: 'x...x...x...x...x...x...x...x...x...', wood: 'x..x..x..x..x..x..x..x..x..x..x..x..' }],
  '4/4': [0.27, { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' }, 2],
  '3/4': [0.24, { kick: 'x.....x.....x.....', hat: '..x.x...x.x...x.x.' }],
  '6/8': [0.2, { kick: 'x.....x.....x.....', snare: '...x.....x.....x..', hat: 'xxxxxxxxxxxxxxxxxx' }],
  straight: [0.25, { kick: 'x...x...x...x...', snare: '..x...x...x...x.', hat: 'xxxxxxxxxxxxxxxx' }],
  swing: [0.25, { kick: 'x...x...x...x...', snare: '..x...x...x...x.', hat: 'xxxxxxxxxxxxxxxx' }, 1, 0.33],
  sync: [0.25, { kick: 'x..x..x.x..x..x.', snare: '..x...x...x...x.', hat: 'xxxxxxxxxxxxxxxx' }],
};

/** A lesson's "Hear it": notes ("C4 E4+G4 r"), a drum groove ("drum:swing") or written lengths over a click ("beat:C4:q E4:h"). */
export function hearPhrase(spec: string, step?: number): Phrase {
  if (spec.startsWith('beat:')) return staffPhrase(spec.slice(5), step, true);
  if (!spec.startsWith('drum:')) return phraseOf(spec.split(' ').map((g) => (g === 'r' ? null : g.split('+'))), { step: step || 0.5 });
  const [len, rows, div = 1, sw = 0] = DRUMS[spec.slice(5)];
  const ev: Phrase = [];
  for (const k of Object.keys(rows) as DrumName[])
    [...rows[k]!].forEach((c, i) => {
      if (c === 'x') ev.push({ t: ((i + (i % 2 ? sw : 0)) * len) / div, drum: k, vel: k === 'hat' ? (i % 2 ? 0.35 : 0.55) : 0.8 });
    });
  return ev.sort((a, b) => a.t - b.t);
}

/** A staff example as music. With a beat, each note keeps its written length over a click. */
export function staffPhrase(line: string, step = 0.5, beat = false): Phrase {
  // `i` counts every item on the staff, bar lines too, so the right note lights up
  const items = parseLine(line).map((it, i) => ({ it, i })).filter((x) => x.it.len);
  let t = 0;
  const ev: Phrase = items.map(({ it, i }, k) => {
    const len = beat ? it.len! * step : step;
    const e: PhraseEvent = { t, m: it.r ? [] : (it.n as string[]).map(toMidi), dur: beat ? len * 0.92 : k === items.length - 1 ? Math.max(len, 1.4) : len * 1.02, vel: beat ? 0.8 : undefined, i };
    t += len;
    return e;
  });
  if (beat) for (let c = 0; c * step < t - 1e-6; c++) ev.push({ t: c * step, drum: c % 4 ? 'tick' : 'tick1', vel: 0.4 });
  return ev.sort((a, b) => a.t - b.t);
}

/** seconds between the notes of an arpeggio */
const CLIMB = 0.2;

/** Every chord broken up from its lowest note to its highest. Over a click (`inTime`) each still fits its own beats; otherwise a chord takes as long as it needs. */
export function arpeggiate(p: Phrase, inTime = false): Phrase {
  if (!p.some((e) => (e.m?.length ?? 0) > 1)) return p;
  const starts = p.filter((e) => !e.drum).map((e) => e.t);
  let late = 0;
  return p.flatMap((e) => {
    if (e.drum) return [e];
    const t = e.t + late;
    const n = e.m?.length ?? 0;
    if (n < 2) return [{ ...e, t }];
    const next = starts.find((s) => s > e.t);
    const len = next === undefined ? (e.dur ?? 1) : next - e.t;
    const gap = inTime ? Math.min(CLIMB, len / n) : CLIMB;
    // the last chord rings on once it is whole
    const room = inTime ? len : next === undefined ? n * CLIMB + 1.2 : Math.max(len, n * CLIMB + 0.25);
    late += room - len;
    return [...e.m!].sort((a, b) => a - b).map((m, k) => ({ ...e, t: t + k * gap, m: [m], dur: room - k * gap }));
  });
}

const CHORD_WORD = /^([A-G][♭♯]?(maj|m|sus|add)?[°ø]?[\d♭♯]*(\/[A-G][♭♯]?)?|[♭♯]?[IViv]+[°ø]?[\d⁰-⁹₀-₉/]*)$/;
export interface ClipChord {
  name: string;
  notes: string[];
}

/** The chords of a "Hear it" example one by one: named when its label lists them ("F7, then home to B♭"), otherwise by their notes. Null when there is only one, or none. */
export function clipChords(label: string, spec: string): { lead: string; named: boolean; chords: ClipChord[] } | null {
  if (spec.includes(':')) return null;
  const all = spec.split(' ').map((g) => g.split('+'));
  const chords = all.filter((g) => g.length > 1);
  if (!chords.length || all.length < 2) return null;
  const [, lead = '', list] = /^(?:([^:]+):\s*)?(.*)$/.exec(label)!;
  const words = list.trim().split(/\s+to\s+|,\s*then\s+(?:home to\s+)?|\s+/);
  if (words.length === all.length && chords.length === all.length && words.every((w) => CHORD_WORD.test(w))) return { lead, named: true, chords: chords.map((notes, i) => ({ name: words[i], notes })) };
  const byNotes = (g: string[]) => [...new Set(g.map((n) => T.name(T.parse(n))))].join(' ');
  return { lead: label, named: false, chords: chords.map((notes) => ({ name: byNotes(notes), notes })) };
}
