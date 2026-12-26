/** A short piece of music as data: what the lessons, exercises and scale cards play. */
import { T, type Spelled } from './theory';

export type DrumName = 'kick' | 'snare' | 'hat' | 'wood' | 'tick' | 'tick1';
export interface PhraseEvent {
  /** seconds from the start */
  t: number;
  m?: number[];
  dur?: number;
  vel?: number;
  /** seconds between the notes of a chord */
  strum?: number;
  drum?: DrumName;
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
