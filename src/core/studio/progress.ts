/** Everything Learn and the piano remember, and how two devices' copies combine: progress only ever adds up. */
import type { ReviewMap } from './plan';
import type { Direction } from './drills';

export interface Macro {
  name: string;
  /** MIDI notes */
  n: number[];
  /** place in the row */
  o: number;
  /** when it was last changed */
  t: number;
}
export interface TwoSongs {
  a: string;
  b: string;
  /** both landed for someone who hadn’t heard the other */
  cold: boolean;
  /** the sound or phrase they have in common */
  shared: string;
  t: number;
}
export interface Studio {
  /** finished lessons */
  done: Record<string, 1>;
  /** songwriting drills you said you did */
  drills: Record<string, 1>;
  /** the two songs of the songwriting capstone */
  two?: TwoSongs;
  /** best end-of-lesson score */
  quiz: Record<string, number>;
  /** exercise → item → [right, asked] */
  stats: Record<string, Record<string, [number, number]>>;
  /** YYYY-MM-DD → questions answered */
  days: Record<string, number>;
  rev: ReviewMap;
  /** days the daily review was finished */
  revs: Record<string, number>;
  /** practice drill → times done, when, and whether it was hard (or the coach pointed at it) */
  prac: Record<string, { n: number; t: number; hard: 0 | 1 }>;
  macros: Record<string, Macro>;
  /** deleted macros, so another device doesn't bring them back */
  gone: Record<string, 1>;
  ear: { drill: string; level: Record<string, number>; dir: Direction };
}

export const freshStudio = (): Studio => ({ done: {}, drills: {}, quiz: {}, stats: {}, days: {}, rev: {}, revs: {}, prac: {}, macros: {}, gone: {}, ear: { drill: 'intervals', level: {}, dir: 'up' } });

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function pick<T>(v: unknown, f: (x: unknown) => T | undefined): Record<string, T> {
  const out: Record<string, T> = {};
  if (isObj(v))
    for (const [k, x] of Object.entries(v)) {
      const y = k === '__proto__' ? undefined : f(x);
      if (y !== undefined) out[k] = y;
    }
  return out;
}
const num = (x: unknown) => (isNum(x) ? x : undefined);
const text = (x: unknown) => (typeof x === 'string' ? x : '');
const flag = (x: unknown) => (x === 1 || x === true ? (1 as const) : undefined);

export const cleanNotes = (n: unknown): number[] =>
  [...new Set((Array.isArray(n) ? n : []).filter((x): x is number => Number.isInteger(x) && x >= 21 && x <= 108))].sort((a, b) => a - b).slice(0, 24);
export const cleanMacroName = (s: unknown) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, 24) : 'Macro');

/** Anything saved before, or brought in from a file or code. */
export function cleanStudio(raw: unknown): Studio {
  const r = isObj(raw) ? raw : {};
  const f = freshStudio();
  const ear = isObj(r.ear) ? r.ear : isObj(r.prefs) && isObj(r.prefs.ear) ? r.prefs.ear : {};
  return {
    done: pick(r.done, flag),
    drills: pick(r.drills, flag),
    ...(isObj(r.two) && { two: { a: text(r.two.a), b: text(r.two.b), cold: r.two.cold === true, shared: text(r.two.shared), t: num(r.two.t) ?? 0 } }),
    quiz: pick(r.quiz, num),
    stats: pick(r.stats, (d) => (isObj(d) ? pick(d, (p) => (Array.isArray(p) && isNum(p[0]) && isNum(p[1]) ? ([p[0], p[1]] as [number, number]) : undefined)) : undefined)),
    days: pick(r.days, num),
    rev: pick(r.rev, (x) => (isObj(x) && isNum(x.b) && isNum(x.due) && isNum(x.t) ? { b: x.b, due: x.due, t: x.t, ...(isNum(x.l) && { l: x.l }) } : undefined)),
    revs: pick(r.revs, num),
    prac: pick(r.prac, (x) => (isObj(x) && isNum(x.n) && isNum(x.t) ? { n: x.n, t: x.t, hard: x.hard ? 1 : 0 } : undefined)),
    macros: pick(r.macros, (m) => {
      const n = isObj(m) ? cleanNotes(m.n) : [];
      return isObj(m) && n.length ? { name: cleanMacroName(m.name), n, o: num(m.o) ?? 0, t: num(m.t) ?? 0 } : undefined;
    }),
    gone: pick(r.gone, flag),
    ear: {
      drill: typeof ear.drill === 'string' ? ear.drill : f.ear.drill,
      level: pick(ear.level, num),
      dir: ['up', 'down', 'both', 'mix'].includes(ear.dir as string) ? (ear.dir as Direction) : 'up',
    },
  };
}

const highest = (a: Record<string, number>, b: Record<string, number>) => {
  const out = { ...a };
  for (const k in b) out[k] = Math.max(out[k] ?? -Infinity, b[k]);
  return out;
};
const latest = <T extends { t: number }>(a: Record<string, T>, b: Record<string, T>) => {
  const out = { ...a };
  for (const k in b) if (!out[k] || b[k].t > out[k].t) out[k] = b[k];
  return out;
};

/** `a` is this device: its choice of exercise is kept, everything else combines. */
export function mergeStudio(a: Studio, b: Studio): Studio {
  const stats: Studio['stats'] = {};
  for (const d of new Set([...Object.keys(a.stats), ...Object.keys(b.stats)])) {
    stats[d] = { ...a.stats[d] };
    for (const [i, y] of Object.entries(b.stats[d] ?? {})) {
      const x = stats[d][i];
      if (!x || y[1] > x[1] || (y[1] === x[1] && y[0] > x[0])) stats[d][i] = y;
    }
  }
  const gone = { ...a.gone, ...b.gone };
  const macros = latest(a.macros, b.macros);
  for (const id in gone) delete macros[id];
  const two = !a.two || (b.two && b.two.t > a.two.t) ? b.two : a.two;
  return { done: { ...a.done, ...b.done }, drills: { ...a.drills, ...b.drills }, ...(two && { two }), quiz: highest(a.quiz, b.quiz), stats, days: highest(a.days, b.days), rev: latest(a.rev, b.rev), revs: highest(a.revs, b.revs), prac: latest(a.prac, b.prac), macros, gone, ear: a.ear };
}

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Days in a row with something done; today still counts as open. */
export function streak(days: Record<string, number>, now = new Date()): number {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days[dayKey(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days[dayKey(d)]) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function tally(s: Studio, drill: string, item: string, ok: boolean) {
  const st = (s.stats[drill] ??= {});
  const [r, t] = st[item] ?? [0, 0];
  st[item] = [r + (ok ? 1 : 0), t + 1];
}
