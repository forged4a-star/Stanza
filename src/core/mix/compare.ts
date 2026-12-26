/** Two versions of a song, line beside line. */
import { normLine } from '../lyrics/timeline';
import { sectionDisplayNames, type Line, type SectionWithLines } from '../model';

export interface Pair {
  was: Line | null;
  now: Line | null;
  same: boolean;
}
export interface PairedPart {
  id: string;
  name: string;
  rows: Pair[];
}

const full = (s: SectionWithLines | undefined) => (s?.lines ?? []).filter((l) => l.text.trim());

/** The same words count most; a line rewritten in place comes next. Retyped lines have a new id but the same words. */
const alike = (a: Line, b: Line) => (normLine(a.text) === normLine(b.text) ? 3 : a.id === b.id ? 2 : 0);

function align(a: Line[], b: Line[]): Pair[] {
  // best[i][j]: how well a from i and b from j can be matched, in order
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) {
      const m = alike(a[i], b[j]);
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], m && m + best[i + 1][j + 1]);
    }
  const rows: Pair[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const m = i < a.length && j < b.length ? alike(a[i], b[j]) : 0;
    if (m && best[i][j] === m + best[i + 1][j + 1]) rows.push({ was: a[i++], now: b[j++], same: m === 3 });
    else if (j >= b.length || (i < a.length && best[i + 1][j] === best[i][j])) rows.push({ was: a[i++], now: null, same: false });
    else rows.push({ was: null, now: b[j++], same: false });
  }
  return rows;
}

export function pairUp(was: SectionWithLines[], now: SectionWithLines[]): PairedPart[] {
  const names = new Map([...was.map((s, i) => [s.id, sectionDisplayNames(was)[i]] as const), ...now.map((s, i) => [s.id, sectionDisplayNames(now)[i]] as const)]);
  // today's order, with parts that are gone put back where they stood
  const order = now.map((s) => s.id);
  was.forEach((s, i) => {
    if (!order.includes(s.id)) order.splice(i ? order.indexOf(was[i - 1].id) + 1 : 0, 0, s.id);
  });
  return order
    .map((id) => {
      const a = full(was.find((s) => s.id === id));
      const b = full(now.find((s) => s.id === id));
      return { id, name: names.get(id)!, rows: align(a, b) };
    })
    .filter((p) => p.rows.length);
}
