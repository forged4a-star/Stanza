/**
 * The analyzer: what can be counted in a whole song. Every finding is a fact
 * about the words on the page, then a question, because the writer may have
 * meant it. No score, and nothing here claims to know if a song is good. The
 * coach, "Coach this" and the whole-song page all read from it.
 */
import { findFlags } from '../lyrics/shape';
import { normLine } from '../lyrics/timeline';
import { sectionDisplayNames, type SectionWithLines } from '../model';
import { analyzeLine } from '../phonetics/line';
import { repeatsOf } from '../song/repeats';
import type { Note } from './coach';

export interface PartNumbers {
  id: string;
  name: string;
  lines: number;
  /** syllables in an average line */
  syllables: number;
  /** end sounds: a letter each time a new one turns up, "·" for a line with no partner */
  rhyme: string;
}
export interface Look {
  /** lines as a listener hears them, repeats included, and how many are the first time */
  heard: number;
  fresh: number;
  parts: PartNumbers[];
  /** the vowel most lines end on, and how many do */
  echo: { word: string; other: string; n: number } | null;
  notes: Note[];
}

interface At {
  id: string;
  text: string;
  s: number;
  l: number;
  syl: number;
  /** vowel of the last leaned-on syllable to the end, and that vowel on its own */
  end: string;
  vowel: string;
  last: string;
}

const FEELINGS = new Set('sad sadness lonely loneliness alone happy happiness angry anger mad afraid scared fear hurt hurting pain broken empty numb depressed anxious love loved hate jealous guilty ashamed hopeless hopeful hope miserable heartbroken lost tired emotion emotions feelings'.split(' '));
const FILLER = new Set('just really very that so well actually kinda'.split(' '));

const root = (w: string) => w.replace(/'s$|'$/g, '').replace(/(ing|in'|ed|es|s)$/, '');
const mainWords = (texts: string[]) => {
  const out = new Map<string, string>();
  for (const t of texts) for (const w of analyzeLine(t).words) if (!w.functionWord && w.norm.length > 2) out.set(root(w.norm), w.norm);
  return out;
};
const mid = (xs: number[]) => {
  const a = [...xs].sort((x, y) => x - y);
  return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : 0;
};
const round = (n: number) => Math.round(n * 10) / 10;
const list = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const quoted = (xs: string[]) => list(xs.map((x) => `“${x}”`));

function read(sections: SectionWithLines[]): At[] {
  return sections.flatMap((s, i) =>
    s.lines
      .filter((l) => l.text.trim())
      .map((l, k) => {
        const info = analyzeLine(l.text.trim());
        const word = info.words[info.words.length - 1];
        const syl = info.syllables;
        // rhyme starts at the last leaned-on syllable of the last word
        let from = syl.length - 1;
        if (word) for (let j = syl.length - 1; j >= word.firstSyl; j--) if (syl[j].stress === 1) { from = j; break; }
        const tail = syl.slice(Math.max(0, from));
        return {
          id: l.id,
          text: l.text.trim(),
          s: i,
          l: k,
          syl: syl.length,
          end: tail.map((x, j) => `${j ? x.onset : ''}|${x.vowel}|${x.coda}`).join('/'),
          vowel: tail[0]?.vowel ?? '',
          last: word?.norm ?? '',
        };
      })
  );
}

/** Letters for the end sounds. A loose rhyme counts: the same leaned-on vowel is enough. */
const letters = (ls: At[]): string => {
  const seen: string[] = [];
  return ls
    .map((l) => {
      if (!l.vowel || ls.filter((x) => x.vowel === l.vowel).length < 2) return '·';
      if (!seen.includes(l.vowel)) seen.push(l.vowel);
      return String.fromCharCode(65 + (seen.indexOf(l.vowel) % 26));
    })
    .join('');
};

export function lookAt(sections: SectionWithLines[], title = ''): Look {
  const names = sectionDisplayNames(sections);
  const all = read(sections);
  const of = (i: number) => all.filter((l) => l.s === i);
  const where = (l: At) => `${names[l.s]}, line ${l.l + 1}`;
  const times = new Map<string, number>();
  for (const l of all) times.set(normLine(l.text), (times.get(normLine(l.text)) ?? 0) + repeatsOf(sections[l.s]));
  const said = (l: At) => times.get(normLine(l.text)) ?? 1;
  const heard = [...times.values()].reduce((a, b) => a + b, 0);

  const parts = sections
    .map((s, i) => ({ s, ls: of(i), i }))
    .filter((p) => p.ls.length)
    .map(({ s, ls, i }) => ({ id: s.id, name: names[i], lines: ls.length, syllables: round(ls.reduce((n, l) => n + l.syl, 0) / ls.length), rhyme: letters(ls) }));

  // end vowels, one vote per different line
  const once = [...new Map(all.map((l) => [normLine(l.text), l])).values()];
  const groups = new Map<string, At[]>();
  for (const l of once) if (l.vowel) groups.set(l.vowel, [...(groups.get(l.vowel) ?? []), l]);
  const top = [...groups.values()].sort((a, b) => b.length - a.length)[0] ?? [];
  const pair = top.find((l) => l.last !== top[0].last);
  const echo = top.length >= 3 && pair ? { word: top[0].last, other: pair.last, n: top.length } : null;

  const checks: Note[] = [];
  const keeps: Note[] = [];
  const told = new Set<string>();

  if (heard >= 8 && times.size === heard)
    checks.push({
      id: 'nothing-returns',
      lineId: all[all.length - 1].id,
      where: 'The whole song',
      found: `All ${heard} lines are new. None of them comes back.`,
      feel: 'It can work like a story does. But a first-time listener has nothing to sing by the end.',
      ask: 'Is that on purpose? If not, which line would you want back?',
      lesson: 'song-1-9',
      see: 'Refrain line',
      drill: 'third-time',
    });

  const verses = sections.map((s, i) => ({ s, i, ls: of(i) })).filter((x) => x.s.kind === 'verse' && x.ls.length > 1);
  if (verses.length > 1) {
    const [a, b] = verses;
    const first = mainWords(a.ls.map((l) => l.text));
    // a line that comes back word for word is a refrain, not a verse that stalled
    const new2 = b.ls.filter((l) => !a.ls.some((x) => normLine(x.text) === normLine(l.text)));
    const second = mainWords((new2.length ? new2 : b.ls).map((l) => l.text));
    const again = [...second].filter(([k]) => first.has(k)).map(([, w]) => w);
    if (again.length >= 3 && again.length / second.size >= 0.4)
      checks.push({
        id: 'verse-again',
        lineId: (new2[0] ?? b.ls[0]).id,
        where: names[b.i],
        found: new2.length ? `${again.length} of the ${second.size} main words here were already in ${names[a.i]}, like ${quoted(again.slice(0, 3))}.` : `Every line here was already in ${names[a.i]}.`,
        feel: 'A listener may think they’ve heard this part before, and stop leaning in.',
        ask: 'What is different now: the time, the place, or what somebody knows? If the point is that nothing changes, keep it.',
        lesson: 'song-2-6',
        see: 'Second-verse slump',
        drill: 'then-what',
      });
  }

  const v = parts.find((p) => sections.find((s) => s.id === p.id)!.kind === 'verse' && p.lines > 1);
  const c = parts.find((p) => sections.find((s) => s.id === p.id)!.kind === 'chorus' && p.lines > 1);
  if (v && c && Math.abs(v.syllables - c.syllables) <= Math.max(0.5, v.syllables * 0.1))
    checks.push({
      id: 'same-pace',
      lineId: all.find((l) => sections[l.s].id === c.id)!.id,
      where: `${v.name} and ${c.name}`,
      found: `Their lines are about as long: ${v.syllables} syllables, then ${c.syllables}.`,
      feel: 'On the page they move at the same pace, so the chorus may not feel like an arrival.',
      ask: 'Does the tune already change it, with longer notes or a higher spot? If not, try fewer words here.',
      lesson: 'song-2-7',
      see: 'Rhythm',
      drill: 'fewer-words',
    });

  for (const [i, s] of sections.entries()) {
    const ls = of(i);
    if (!ls.length || told.has(ls.map((l) => normLine(l.text)).join('|'))) continue;
    // a chorus that comes back is only talked about once
    told.add(ls.map((l) => normLine(l.text)).join('|'));

    const named = [...new Set(ls.flatMap((l) => analyzeLine(l.text).words.map((w) => w.norm)).filter((w) => FEELINGS.has(w)))];
    if (s.kind !== 'chorus' && named.length >= 2) {
      const at = ls.find((l) => analyzeLine(l.text).words.some((w) => FEELINGS.has(w.norm)))!;
      checks.push({
        id: `named-${s.id}`,
        lineId: at.id,
        where: names[i],
        found: `This part names the feeling: ${quoted(named.slice(0, 4))}.`,
        feel: 'A listener is told what to feel before they’ve seen why.',
        ask: 'What would a camera see here instead? One plain line can stay, if it’s the one you mean most.',
        lesson: 'song-2-1',
        see: 'Image or label',
        drill: 'film-it',
      });
    }

    const typical = mid(ls.map((l) => l.syl));
    const odd = ls.length >= 3 ? ls.filter((l) => l.syl - typical >= 4 && l.syl >= typical * 1.5) : [];
    const short = ls.length >= 3 ? ls.filter((l) => typical - l.syl >= 4 && l.syl <= typical * 0.5) : [];
    for (const l of [...odd, ...short]) {
      const long = odd.includes(l);
      if (said(l) > 1 || !long)
        keeps.push({
          id: `odd-${l.id}`,
          lineId: l.id,
          where: where(l),
          found: `${l.syl} ${l.syl === 1 ? 'syllable' : 'syllables'}, where the lines around it have about ${round(typical)}.${said(l) > 1 ? ` You sing it ${said(l) === 2 ? 'twice' : `${said(l)} times`}.` : ''}`,
          feel: long ? 'It spills over the edge, and it comes back doing it. That’s the kind of line people remember.' : 'It stops short, so everything after it lands in the gap.',
          ask: 'Keep this, unless it was an accident. Don’t even it out to match.',
          lesson: 'song-2-13',
          see: 'Keep useful weirdness',
          drill: '',
          keep: true,
        });
      else
        checks.push({
          id: `long-${l.id}`,
          lineId: l.id,
          where: where(l),
          found: `${l.syl} syllables, where the lines around it have about ${round(typical)}.`,
          feel: 'It may have to be rushed to fit, and rushed words are hard to catch.',
          ask: 'Sing it at speed. If you trip, which small word can go?',
          lesson: 'song-1-8',
          see: 'Adding or cutting syllables',
          drill: 'same-count',
        });
    }

    const code = letters(ls);
    if (ls.length >= 4 && [...code].filter((x) => x === '·').length === 1) {
      const l = ls[code.indexOf('·')];
      if (!odd.includes(l) && !short.includes(l))
        keeps.push({
          id: `free-${l.id}`,
          lineId: l.id,
          where: where(l),
          found: 'Every other line in this part has a partner that sounds like it. This one doesn’t.',
          feel: 'The ear was waiting for a match, so this line sticks out.',
          ask: 'Keep this if it’s the line you want noticed. If it isn’t, it’s taking the light from another one.',
          lesson: 'song-1-5',
          see: 'When not to rhyme',
          drill: '',
          keep: true,
        });
    }
    if (ls.length >= 4 && ls.every((l) => l.end === ls[0].end) && new Set(ls.map((l) => l.last)).size > 2)
      checks.push({
        id: `stacked-${s.id}`,
        lineId: ls[2].id,
        where: names[i],
        found: `All ${ls.length} lines end on the same full rhyme.`,
        feel: 'By the third one a listener can guess the word before you sing it.',
        ask: 'Is it a chant? Then keep it. If not, let one of them match only on the vowel.',
        lesson: 'song-4-5',
        see: 'Stacked end rhymes',
        drill: 'loose-rhyme',
      });
    for (const l of ls) {
      const f = [...new Set(analyzeLine(l.text).words.map((w) => w.norm).filter((w) => FILLER.has(w)))];
      if (f.length >= 2)
        checks.push({
          id: `filler-${l.id}`,
          lineId: l.id,
          where: where(l),
          found: `It has ${quoted(f)}.`,
          feel: 'Small words can sound like real talk. They can also hide the one that matters.',
          ask: 'Sing it without them. Do you miss any?',
          lesson: 'song-2-12',
          see: 'Filler',
          drill: 'last-word',
        });
    }
  }

  const seen = new Set<string>();
  for (const f of findFlags(sections)) {
    const l = all.find((x) => x.id === f.lineId);
    if (!l || f.kind === 'repeat') continue;
    const rhyme = f.kind === 'cliche-rhyme';
    const line = sections[l.s].lines.find((x) => x.id === l.id)!.text;
    const bit = line.slice(f.start, f.end).toLowerCase();
    // the same phrase in every chorus is one finding
    if (seen.has(`${rhyme}${bit}`)) continue;
    seen.add(`${rhyme}${bit}`);
    checks.push(
      rhyme
        ? {
            id: `rhyme-${l.id}`,
            lineId: l.id,
            where: where(l),
            found: `${f.message.replace(/^(\S+) \/ (\S+).*$/, '“$1” and “$2”')} rhyme in a great many songs.`,
            feel: 'Once the first word goes by, a listener may already hear the second.',
            ask: 'Is it the word you mean, or the word that rhymed? A looser rhyme gives you more to pick from.',
            lesson: 'song-1-5',
            see: 'Family rhyme',
            drill: 'loose-rhyme',
          }
        : {
            id: `heard-${l.id}`,
            lineId: l.id,
            where: where(l),
            found: `“${bit}” is a phrase people have heard many times.`,
            feel: 'It’s clear, but it can slide past without a picture.',
            ask: 'Is it here on purpose, to be turned around? If not, what did it look like when it happened to you?',
            lesson: 'song-2-3',
            see: 'Twisting a cliché',
            drill: 'turn-it',
          }
    );
  }

  const t = normLine(title);
  if (t && t !== 'untitled' && all.length >= 6 && !all.some((l) => ` ${normLine(l.text)} `.includes(` ${t} `)))
    checks.push({
      id: 'title',
      lineId: all[0].id,
      where: 'The title',
      found: `The song is called “${title.trim()}”, and no line says it.`,
      feel: 'Someone who loved it may not know what to search for.',
      ask: 'On purpose? Plenty of songs do it. If not, where would it land hardest?',
      lesson: 'song-1-3',
      see: 'Where the title goes',
      drill: 'title-spots',
    });

  return { heard, fresh: times.size, parts, echo, notes: [...checks, ...keeps] };
}
