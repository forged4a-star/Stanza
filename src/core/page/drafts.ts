/** Older drafts of a song: which are worth showing, and what became of each line. */
import { normLine } from '../lyrics/timeline';
import type { SectionWithLines, SongDoc } from '../model';

/** The words alone, for telling two drafts apart. */
export const wordsOf = (d: Pick<SongDoc, 'sections'>) =>
  d.sections
    .flatMap((s) => s.lines.map((l) => l.text.trim()))
    .filter(Boolean)
    .join('\n');

/**
 * Drafts (newest first) whose words differ from the song now and from the draft shown
 * before them. One you named is kept even if the next is the same.
 */
export function worthShowing<T extends { auto: boolean; data: Pick<SongDoc, 'sections'> }>(drafts: T[], now: Pick<SongDoc, 'sections'>): T[] {
  const today = wordsOf(now);
  let last = today;
  return drafts.filter((d) => {
    const w = wordsOf(d.data);
    if (!w || w === today || (w === last && d.auto)) return false;
    last = w;
    return true;
  });
}

/** here: still in the song. rewritten: the line is there with other words. gone: cut. */
export type Fate = { is: 'here' } | { is: 'rewritten'; now: string } | { is: 'gone' };

export function fates(draft: SectionWithLines[], now: SectionWithLines[]): Record<string, Fate> {
  const lines = new Map(now.flatMap((s) => s.lines.map((l) => [l.id, l] as const)));
  const have = new Set([...lines.values()].map((l) => normLine(l.text)));
  const out: Record<string, Fate> = {};
  for (const l of draft.flatMap((s) => s.lines)) {
    if (!l.text.trim()) continue;
    const mine = lines.get(l.id);
    out[l.id] = have.has(normLine(l.text)) ? { is: 'here' } : mine ? { is: 'rewritten', now: mine.text.trim() } : { is: 'gone' };
  }
  return out;
}

/** Where a cut line goes back in: by the neighbours it had that are still here, else the end of its part, else the end of the song. */
export function placeFor(draft: SectionWithLines[], now: SectionWithLines[], lineId: string): { sectionId: string; index: number } | null {
  const at = (id: string) => {
    for (const s of now) {
      const i = s.lines.findIndex((l) => l.id === id);
      if (i >= 0) return { sectionId: s.id, index: i };
    }
    return null;
  };
  const part = draft.find((s) => s.lines.some((l) => l.id === lineId));
  if (!part) return null;
  const i = part.lines.findIndex((l) => l.id === lineId);
  for (let k = i - 1; k >= 0; k--) {
    const p = at(part.lines[k].id);
    if (p) return { ...p, index: p.index + 1 };
  }
  for (let k = i + 1; k < part.lines.length; k++) {
    const p = at(part.lines[k].id);
    if (p) return p;
  }
  const home = now.find((s) => s.id === part.id) ?? now[now.length - 1];
  return home ? { sectionId: home.id, index: home.lines.length } : null;
}

/** "Today", "Yesterday", "Tuesday", "3 December" */
export function dayOf(ms: number, now: number): string {
  const day = (x: number) => new Date(x).setHours(0, 0, 0, 0);
  const ago = Math.round((day(now) - day(ms)) / 86400000);
  if (ago <= 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  const d = new Date(ms);
  if (ago < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date(now).getFullYear() && { year: 'numeric' }) });
}
