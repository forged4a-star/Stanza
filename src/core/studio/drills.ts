/** The nine ear-training and reading exercises. */
import { bar, DRILLS as RAW, playBar, rootFrom, setting, toItems, whyBar } from './drillsImpl';
import type { Phrase, StaffItem } from './phrase';
import { phraseOf } from './phrase';
import { Picker, type Asked } from './plan';
import type { StaffOptions } from './staff';
import { T, type Spelled } from './theory';

export interface DrillItem {
  id: string;
  label: string;
  sub?: string;
  /** rhythm answers are drawn, not written */
  bar?: string;
}
type Notes = (Spelled | Spelled[])[];
interface RawDrill {
  id: string;
  name: string;
  ask: string;
  levels: string[];
  how: string;
  /** read from the page instead of heard */
  paper?: number;
  custom?: 'melody' | 'rhythm';
  ref?: number;
  items?: (l: number) => DrillItem[];
  ctx?: (l: number) => Record<string, unknown>;
  notes?: (it: DrillItem, c: Record<string, unknown>) => Notes;
  play?: (n: Notes, st: null, c: Record<string, unknown>, again?: string) => Phrase;
  why?: (w: DrillItem, it: DrillItem, c: Record<string, unknown>) => string;
  tell?: (it: DrillItem, c: Record<string, unknown>) => string;
  home?: (c: Record<string, unknown>) => Phrase;
  walk?: (it: DrillItem, c: Record<string, unknown>) => Phrase;
  alt?: [string, (n: Notes) => Phrase];
  face?: (n: Notes, c: Record<string, unknown>, it: DrillItem) => StaffOptions;
}
export const DRILLS = RAW as unknown as RawDrill[];
export type Drill = RawDrill;
export type Direction = 'up' | 'down' | 'both' | 'mix';

export interface Question {
  drill: Drill;
  level: number;
  /** empty for "echo a melody", which is answered on the piano */
  items: DrillItem[];
  it: DrillItem;
  c: Record<string, unknown>;
  notes: Notes;
  /** key signature for the melody staff */
  key?: number;
}

export const drillById = (id: string) => DRILLS.find((d) => d.id === id) ?? DRILLS[0];
export const drillLevels = (drill: string, item: string): number[] => {
  const d = DRILLS.find((x) => x.id === drill);
  return d?.items ? d.levels.map((_, l) => l).filter((l) => d.items!(l).some((x) => x.id === item)) : [];
};

/** A question on a chosen item (the daily review), or the item practice needs most. */
export function makeQuestion(drillId: string, level: number, opts: { item?: string; stats?: Record<string, [number, number]>; hist?: Asked[]; dir?: Direction } = {}): Question {
  const d = drillById(drillId);
  const l = Math.max(0, Math.min(d.levels.length - 1, level));
  setting.dir = opts.dir ?? 'up';
  if (d.custom === 'rhythm') {
    const set = new Set<string>();
    while (set.size < 4) set.add(bar(l) as string);
    const items = [...set].map((s) => ({ id: s, label: '', bar: s }));
    return { drill: d, level: l, items, it: Picker.next(items, {}, opts.hist ?? []), c: {}, notes: [] };
  }
  if (d.custom === 'melody') {
    const degs = T.scale('major').degs;
    const root = rootFrom(57, 64, degs) as Spelled;
    const pick = (a: number[]) => a[Math.floor(Math.random() * a.length)];
    let p = pick([0, 2, 4]);
    const seq = [p];
    while (seq.length < l + 3) {
      const x = p + (l < 3 && Math.random() < 0.75 ? pick([-1, 1]) : pick([-3, -2, -1, 1, 2, 3]));
      if (x < 0 || x > 7) continue;
      p = x;
      seq.push(p);
    }
    return { drill: d, level: l, items: [], it: { id: `level${l + 1}`, label: '' }, c: {}, notes: seq.map((i) => T.add(root, i === 7 ? '8' : degs[i])), key: T.sig(root) };
  }
  const items = d.items!(l);
  const it = items.find((x) => x.id === opts.item) ?? Picker.next(items, opts.stats ?? {}, opts.hist ?? []);
  const c = d.ctx!(l);
  return { drill: d, level: l, items, it, c, notes: d.notes!(it, c) };
}

export function questionPhrase(q: Question, again?: string): Phrase {
  if (q.drill.custom === 'rhythm') return playBar(q.it.bar) as Phrase;
  if (q.drill.custom === 'melody') return phraseOf(q.notes, { step: 0.5 });
  return q.drill.play!(q.notes, null, q.c, again);
}

/** What one of the answers would have sounded like in this question. */
export function answerPhrase(q: Question, it: DrillItem): Phrase {
  if (it.bar) return playBar(it.bar) as Phrase;
  const c = { ...q.c };
  delete c.n;
  return q.drill.play!(q.drill.notes!(it, c), null, c);
}

export const whyWrong = (q: Question, mine: DrillItem): string => (mine.bar ? `${whyBar(mine, q.it)} Play both and count along.` : q.drill.why!(mine, q.it, q.c));
export const whyRight = (q: Question): string => (q.it.bar ? 'You read it exactly.' : q.drill.tell!(q.it, q.c));
export const barItems = (s: string): StaffItem[] => toItems(s) as StaffItem[];

/** The staff to show once a question is answered (or straight away for reading exercises). */
export function questionStaff(q: Question): StaffOptions {
  if (q.drill.face) return q.drill.face(q.notes, q.c, q.it);
  if (q.drill.custom === 'rhythm') return { clef: 'treble', items: barItems(q.it.bar!), time: '44' as string, min: 150, title: 'The bar that was played' };
  const together = q.drill.id === 'chords' || q.drill.id === 'progs' || q.c.dir === 'both';
  const low = Math.min(...(q.notes.flat() as Spelled[]).map(T.midi));
  return { clef: low < 53 ? 'grand' : 'treble', key: q.key, items: q.notes.map((n) => ({ n, d: together ? 'w' : 'q' })), min: 150, title: q.it.label || 'The melody' };
}
