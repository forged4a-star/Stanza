/**
 * The coach without any AI. It looks at one line, the one the writer said
 * matters most, and at what comes back around it. It says what it found, what a
 * listener might feel there, and asks for one thing. It never writes a line, and
 * it doesn't pretend to know what the words mean.
 */
import { normLine } from '../lyrics/timeline';
import { sectionDisplayNames, type SectionWithLines } from '../model';
import { repeatsOf } from '../song/repeats';
import { lookAt } from './look';

export interface Heart {
  id: string;
  text: string;
}
export interface Note {
  id: string;
  lineId: string;
  /** "Verse 2, line 3" */
  where: string;
  found: string;
  feel: string;
  /** what to try */
  ask: string;
  /** the lesson, the topic in it, and a drill for it ('' when there is none) */
  lesson: string;
  see: string;
  drill: string;
  /** odd, and worth leaving alone */
  keep?: true;
}

/** the lesson about lines that come back */
const RETURNS = 'song-3-4';

const wordsOf = (s: string) => normLine(s).split(' ').filter(Boolean);

/** How many words differ between two texts: the ones taken out or put in, whichever is more. */
export function wordsChanged(a: string, b: string): number {
  const x = wordsOf(a);
  const y = wordsOf(b);
  // longest run of words they share, in order
  let row = new Array<number>(y.length + 1).fill(0);
  for (const w of x) {
    const next = [0];
    for (let j = 0; j < y.length; j++) next.push(w === y[j] ? row[j] + 1 : Math.max(row[j + 1], next[j]));
    row = next;
  }
  return Math.max(x.length, y.length) - row[y.length];
}

/** The line that matters, wherever it is now: by its place, or by its words if those moved. */
export function heartNow(sections: SectionWithLines[], h: Heart | null): Heart | null {
  if (!h) return null;
  const all = sections.flatMap((s) => s.lines).filter((l) => l.text.trim());
  const mine = all.find((l) => l.id === h.id);
  const same = all.find((l) => normLine(l.text) === normLine(h.text));
  const got = mine && normLine(mine.text) === normLine(h.text) ? mine : (same ?? mine);
  return got ? { id: got.id, text: got.text.trim() } : null;
}

interface At {
  id: string;
  text: string;
  /** which section, and which line in it, counting only lines with words */
  s: number;
  l: number;
  of: number;
}

/** Everything worth saying, the most useful first. The coach gives one at a time. */
export function notesFor(sections: SectionWithLines[], heart: Heart, /** you only asked about this line; you didn't say it matters most */ asked = false): Note[] {
  const names = sectionDisplayNames(sections);
  const all: At[] = sections.flatMap((s, i) => {
    const full = s.lines.filter((l) => l.text.trim());
    return full.map((l, k) => ({ id: l.id, text: l.text.trim(), s: i, l: k, of: full.length }));
  });
  const me = all.find((l) => l.id === heart.id);
  if (!me) return [];
  const len = wordsOf(me.text).length;
  const kin = all.map((l) => ({ ...l, off: wordsChanged(me.text, l.text) })).filter((l) => l.off === 0 || (len >= 3 && l.off <= len / 2));
  const same = kin.filter((l) => l.off === 0);
  const again = same.reduce((n, l) => n + repeatsOf(sections[l.s]), 0);
  const where = (l: At) => `${names[l.s]}, line ${l.l + 1}`;
  const first = all.indexOf(all.find((l) => l.id === kin[0].id)!);
  const last = all.indexOf(all.find((l) => l.id === kin[kin.length - 1].id)!);
  const isKin = new Set(kin.map((l) => l.id));
  // new words between the first time and the last
  const between = all.slice(first, last + 1).filter((l) => !isKin.has(l.id));
  const out: Note[] = [];

  if (again === 1 && kin.length === 1) {
    out.push({
      id: 'once',
      lineId: me.id,
      where: where(me),
      found: asked ? 'The song says this line once.' : 'You said this line matters most. The song says it once.',
      feel: 'Someone hearing it for the first time gets one chance at it, and then it’s gone.',
      ask: asked ? 'Is this one they should remember? If so, let it come back: end another part on it.' : 'Let it come back. End another part on it, or give it a part of its own.',
      lesson: RETURNS,
      see: 'Say it, confirm it, change it',
      drill: 'third-time',
    });
  } else {
    const off = kin.filter((l) => l.off >= 3).sort((a, b) => b.off - a.off)[0];
    if (off)
      out.push({
        id: 'too-many',
        lineId: off.id,
        where: where(off),
        found: `The line comes back here with ${off.off} words different.`,
        feel: 'A listener may hear a new line, instead of the old one changed.',
        ask: 'Is that on purpose? If not, put back every word but the one that matters.',
        lesson: RETURNS,
        see: 'Change one small thing',
        drill: 'one-word',
      });
    if (!between.length)
      out.push({
        id: 'nothing-between',
        lineId: kin[kin.length - 1].id,
        where: where(kin[kin.length - 1]),
        found: 'The line comes back, but nothing new has happened since the last time.',
        feel: 'It gets stronger, like saying something twice. It can’t mean anything new yet.',
        ask: 'Put something between the two times: a new moment, a later day, another person.',
        lesson: RETURNS,
        see: 'Same words, new meaning',
        drill: 'three-meanings',
      });
    else if (!off)
      out.push({
        id: 'meaning',
        lineId: kin[kin.length - 1].id,
        where: where(kin[kin.length - 1]),
        found: `The line comes back after ${between.length} new ${between.length === 1 ? 'line' : 'lines'}.`,
        feel: 'Now a listener knows more than they did. That’s where the same words can start to hurt.',
        ask: 'Say out loud what it means the first time, then here. If the two are the same, change what happens just before it.',
        lesson: RETURNS,
        see: 'Same words, new meaning',
        drill: 'three-meanings',
      });
    if (again >= 3 && kin.length > 1 && kin.every((l) => l.off === 0))
      out.push({
        id: 'last-time',
        lineId: kin[kin.length - 1].id,
        where: where(kin[kin.length - 1]),
        found: `You sing it ${again} times, the same every time.`,
        feel: 'By the last one a listener is waiting for it, so one new word would be loud.',
        ask: 'Is it the same on purpose? If not, try one different word here, and leave the rest.',
        lesson: RETURNS,
        see: 'Change one small thing',
        drill: 'one-word',
      });
  }
  if (me.of >= 3 && me.l > 0 && me.l < me.of - 1)
    out.push({
      id: 'middle',
      lineId: me.id,
      where: where(me),
      found: `It sits in the middle of ${names[me.s]}, with another line right behind it.`,
      feel: 'There’s no room after it, so it may go by before a listener takes it in.',
      ask: 'Try it as the last line of this part, and leave a breath after it.',
      lesson: RETURNS,
      see: 'Say it, confirm it, change it',
      drill: 'third-time',
    });
  return out;
}

/** About one line, or one part. For a part: the line in it that comes back most, or that none does. */
export function spotNotes(sections: SectionWithLines[], spot: { lineId?: string; sectionId?: string }): Note[] {
  const mine = new Set(spot.lineId ? [spot.lineId] : sections.find((s) => s.id === spot.sectionId)?.lines.map((l) => l.id));
  const counted = lookAt(sections).notes.filter((n) => mine.has(n.lineId) && n.where !== 'The whole song');
  // the ones about how it sounds first, then what comes back
  return [...counted, ...returning(sections, spot)];
}

function returning(sections: SectionWithLines[], spot: { lineId?: string; sectionId?: string }): Note[] {
  if (spot.lineId) return notesFor(sections, { id: spot.lineId, text: '' }, true);
  const i = sections.findIndex((s) => s.id === spot.sectionId);
  const mine = (sections[i]?.lines ?? []).filter((l) => l.text.trim());
  if (!mine.length) return [];
  const all = sections.flatMap((s) => s.lines.filter((l) => l.text.trim()).map((l) => ({ words: normLine(l.text), n: repeatsOf(s) })));
  const times = mine.map((l) => all.reduce((n, x) => n + (x.words === normLine(l.text) ? x.n : 0), 0));
  const most = Math.max(...times);
  if (most > 1) return notesFor(sections, { id: mine[times.indexOf(most)].id, text: '' }, true);
  const name = sectionDisplayNames(sections)[i];
  const end = mine[mine.length - 1];
  return [
    {
      id: 'once',
      lineId: end.id,
      where: `${name}, line ${mine.length}`,
      found: `No line in ${name} comes back anywhere in the song.`,
      feel: 'A listener can enjoy it, but there’s nothing here to sing along to the second time.',
      ask: 'That can be right. If you want them to hold on to something here, pick one line and let it return.',
      lesson: RETURNS,
      see: 'Say it, confirm it, change it',
      drill: 'third-time',
    },
  ];
}

/** In a Mix, what the lesson is about comes first. */
export function coachNotes(sections: SectionWithLines[], heart: Heart, lesson: string): Note[] {
  const about = lesson === RETURNS ? [] : lookAt(sections).notes.filter((n) => n.lesson === lesson);
  return [...about, ...notesFor(sections, heart)];
}

export const nextNote = (notes: Note[], seen: string[]): Note | null => notes.find((n) => !seen.includes(n.id)) ?? null;
