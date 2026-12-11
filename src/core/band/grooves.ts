/**
 * Drum patterns: 16 sixteenth-note steps per bar, a loudness 0..1 per step
 * for each drum. Low is sparse (kick and hat), Mid is the groove, High is
 * busier. Bars of other lengths use the steps they have room for.
 */
export type Feel = 'pop' | 'rock' | 'ballad' | 'folk' | 'hiphop' | 'four';
export const FEELS: Feel[] = ['pop', 'rock', 'ballad', 'folk', 'hiphop', 'four'];
export const FEEL_NAMES: Record<Feel, string> = { pop: 'Pop', rock: 'Rock', ballad: 'Ballad', folk: 'Folk', hiphop: 'Hip-hop', four: 'Four on the floor' };
export type Energy = 'low' | 'mid' | 'high';
export const ENERGIES: Energy[] = ['low', 'mid', 'high'];

export interface Groove {
  kick: number[];
  snare: number[];
  hat: number[];
  open: number[];
}

/** "x" loud, "o" soft, "." rest */
const p = (s: string) => [...s.replace(/\s/g, '')].map((c) => (c === 'x' ? 1 : c === 'o' ? 0.55 : 0));

const g = (kick: string, snare: string, hat: string, open = '................'): Groove => ({ kick: p(kick), snare: p(snare), hat: p(hat), open: p(open) });

export const GROOVES: Record<Feel, Record<Energy, Groove>> = {
  pop: {
    low: g('x... .... x... ....', '.... .... .... ....', 'x... x... x... x...'),
    mid: g('x... ..x. x... ....', '.... x... .... x...', 'x.o. x.o. x.o. x.o.'),
    high: g('x... ..x. x.x. ....', '.... x... .... x..o', 'xoxo xoxo xoxo xoxo', '.... .... .... ..x.'),
  },
  rock: {
    low: g('x... .... x... ....', '.... .... .... ....', 'x.x. x.x. x.x. x.x.'),
    mid: g('x... .... x.x. ....', '.... x... .... x...', 'x.x. x.x. x.x. x.x.'),
    high: g('x.x. ..x. x.x. ..x.', '.... x... .... x...', 'xxxx xxxx xxxx xxxx', '.... .... .... ..x.'),
  },
  ballad: {
    low: g('x... .... .... ....', '.... .... .... ....', 'o... o... o... o...'),
    mid: g('x... .... ..x. ....', '.... .... x... ....', 'x.o. x.o. x.o. x.o.'),
    high: g('x... ..x. x... ....', '.... x... .... x...', 'x.o. x.o. x.o. x.o.', '.... .... .... x...'),
  },
  folk: {
    low: g('x... .... x... ....', '.... .... .... ....', '.... x... .... x...'),
    mid: g('x... .... x... ....', '.... x... .... x...', 'x.o. x.o. x.o. x.o.'),
    high: g('x... ..x. x... ..x.', '.... x..o .... x...', 'xoxo xoxo xoxo xoxo'),
  },
  hiphop: {
    low: g('x... .... ..x. ....', '.... .... .... ....', 'x.x. x.x. x.x. x.x.'),
    mid: g('x... ...x ..x. ....', '.... x... .... x...', 'x.x. x.x. x.x. x.x.'),
    high: g('x..x ...x ..x. .x..', '.... x... .... x...', 'xxxx xxxx xxxx xoxx', '.... .... .... ...x'),
  },
  four: {
    low: g('x... x... x... x...', '.... .... .... ....', '.... .... .... ....'),
    mid: g('x... x... x... x...', '.... x... .... x...', '..x. ..x. ..x. ..x.'),
    high: g('x... x... x... x...', '.... x... .... x...', 'xoxo xoxo xoxo xoxo', '..x. ..x. ..x. ..x.'),
  },
};

/** the last beat of a bar before a new part, played on toms and snare */
export const FILL: { step: number; kind: 'tom' | 'snare'; gain: number }[] = [
  { step: 12, kind: 'tom', gain: 0.9 },
  { step: 13, kind: 'tom', gain: 0.8 },
  { step: 14, kind: 'snare', gain: 0.85 },
  { step: 15, kind: 'snare', gain: 1 },
];
