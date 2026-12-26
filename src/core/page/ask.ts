/**
 * What the page says when you ask about a word: which words on the page rhyme
 * with it, which syllables near it echo its vowel, and how long each line is.
 */
import type { SectionWithLines } from '../model';
import { analyzeLine, wordAtOffset, type LineInfo } from '../phonetics/line';
import { nearRhymes, perfectRhymes } from '../phonetics/lookup';
import { pronounce, rhymeKey } from '../phonetics/pronounce';
import { parseTail, tailScore, tailsEqual } from '../phonetics/sound';

export interface Asked {
  /** as written */
  word: string;
  norm: string;
  lineId: string;
}

export interface Glow {
  from: number;
  to: number;
  kind: 'rhyme' | 'echo';
}

export interface Answer {
  counts: Record<string, number>;
  glows: Record<string, Glow[]>;
  /** any vowel echo at all */
  echoes: boolean;
}

const lastWord = (info: LineInfo) => [...info.words].reverse().find((w) => w.sylCount) ?? null;

/**
 * The word you mean: the one the caret is on, or the line's last (caret -1).
 * On an empty line, the end of the line before it, since that is what you are answering.
 */
export function askedAt(sections: SectionWithLines[], lineId: string, caret: number): Asked | null {
  const flat = sections.flatMap((s) => s.lines);
  let i = flat.findIndex((l) => l.id === lineId);
  if (i < 0) return null;
  const own = !!flat[i].text.trim();
  while (i > 0 && !flat[i].text.trim()) i--;
  const line = flat[i];
  const info = analyzeLine(line.text);
  const at = own && caret >= 0 && caret < line.text.trimEnd().length ? wordAtOffset(info, caret) : null;
  const w = at?.sylCount ? at : lastWord(info);
  return w && { word: w.text.replace(/^['‘’]+|['‘’]+$/g, ''), norm: w.norm, lineId: line.id };
}

type Tail = ReturnType<typeof parseTail>;
const known = new Map<string, Tail[]>();
function tailsOf(norm: string): Tail[] {
  let t = known.get(norm);
  if (!t) {
    t = pronounce(norm)
      .prons.map(rhymeKey)
      .filter((k): k is string => !!k)
      .map(parseTail);
    if (known.size > 2000) known.clear();
    known.set(norm, t);
  }
  return t;
}

/** close enough that you would hear it as a rhyme */
const NEAR = 0.8;

export function answer(sections: SectionWithLines[], asked: Asked): Answer {
  const out: Answer = { counts: {}, glows: {}, echoes: false };
  const mine = tailsOf(asked.norm);
  const vowel = mine[0]?.[0]?.v;
  for (const s of sections) {
    const near = s.lines.some((l) => l.id === asked.lineId);
    for (const l of s.lines) {
      const info = analyzeLine(l.text);
      if (!info.syllables.length) continue;
      out.counts[l.id] = info.syllables.length;
      const last = lastWord(info);
      const glows: Glow[] = [];
      for (const w of info.words) {
        if (!w.sylCount) continue;
        const syls = info.syllables.slice(w.firstSyl, w.firstSyl + w.sylCount);
        const end = w === last;
        const same = w.norm === asked.norm;
        // a word said again mid-line is repetition, not a rhyme
        const tail = same
          ? end || l.id === asked.lineId
            ? mine[0]
            : undefined
          : end || !w.functionWord
            ? tailsOf(w.norm).find((x) => mine.some((m) => tailsEqual(x, m) || tailScore(x, m) >= NEAR))
            : undefined;
        if (tail) glows.push({ from: syls[Math.max(0, syls.length - tail.length)].start, to: w.end, kind: 'rhyme' });
        else if (near && !same)
          for (const y of syls)
            if (y.vowel === vowel && y.level > 0) {
              glows.push({ from: y.start, to: y.end, kind: 'echo' });
              out.echoes = true;
            }
      }
      if (glows.length) out.glows[l.id] = glows;
    }
  }
  return out;
}

/** A handful of rhymes, the everyday words first; near ones only when there are few true ones. */
export function fewRhymes(word: string, n = 8): string[] {
  const got = perfectRhymes(word, { limit: n }).map((h) => h.word);
  if (got.length < 4) for (const h of nearRhymes(word, { limit: n })) if (!got.includes(h.word) && got.length < n) got.push(h.word);
  return got.slice(0, n);
}

/** Cut a text where its glow changes. */
export function spansOf(text: string, glows: Glow[]): { text: string; kind: Glow['kind'] | null }[] {
  const out: { text: string; kind: Glow['kind'] | null }[] = [];
  let at = 0;
  for (const g of glows) {
    if (g.from > at) out.push({ text: text.slice(at, g.from), kind: null });
    out.push({ text: text.slice(g.from, g.to), kind: g.kind });
    at = g.to;
  }
  if (at < text.length) out.push({ text: text.slice(at), kind: null });
  return out;
}
