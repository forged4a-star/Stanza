import { GLOSSARY, LESSONS, plain } from './content';
import { BAND, bandPart } from './band';
import { SONGCRAFT } from './songcraft';

export interface LearnHit {
  kind: 'lesson' | 'term';
  title: string;
  note: string;
  route: string;
}
interface Entry {
  hit: LearnHit;
  name: string;
  text: string;
}
let index: Entry[] | null = null;
const strings = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);

/** Lessons and glossary terms holding these words; names first. */
export function searchLearn(query: string, limit = 12): LearnHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  index ??= [
    ...GLOSSARY.map(([term, meaning, lesson]) => ({ hit: { kind: 'term' as const, title: term, note: plain(meaning), route: `/learn/lesson/${lesson}` }, name: term.toLowerCase(), text: plain(meaning).toLowerCase() })),
    ...LESSONS.map((l) => ({ hit: { kind: 'lesson' as const, title: l.t, note: plain(l.sum), route: `/learn/lesson/${l.id}` }, name: l.t.toLowerCase(), text: plain([l.sum, ...strings(l.body)].join(' ')).toLowerCase() })),
    ...BAND.map((l) => ({ hit: { kind: 'lesson' as const, title: `${bandPart(l.part)!.name}: ${l.t}`, note: plain(l.sum), route: `/learn/lesson/${l.id}` }, name: l.t.toLowerCase(), text: plain([bandPart(l.part)!.name, l.sum, ...strings(l.body)].join(' ')).toLowerCase() })),
    ...SONGCRAFT.map((l) => ({ hit: { kind: 'lesson' as const, title: l.t, note: plain(l.sum), route: `/learn/lesson/${l.id}` }, name: l.t.toLowerCase(), text: plain([l.sum, ...strings([l.covers, l.listen, l.drill])].join(' ')).toLowerCase() })),
  ];
  const rank = (x: Entry) => (x.name.startsWith(q) ? 0 : x.name.includes(q) ? 1 : x.text.includes(q) ? 2 : 3);
  return index.map((x) => ({ x, r: rank(x) })).filter((y) => y.r < 3).sort((a, b) => a.r - b.r).slice(0, limit).map((y) => y.x.hit);
}
