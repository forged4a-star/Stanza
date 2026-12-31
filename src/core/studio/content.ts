/** The lessons, glossary and tips. */
import glossary from './content/glossary.json';
import lessons from './content/lessons.json';
import tips from './content/tips.json';
import units from './content/units.json';

import type { GrooveSpec, TabSpec } from './tab';
import type { Tool } from './songcraft';

/** [question, options, right index, why it is right, why not (per option), heading to go back to, something to hear first] */
export type Quiz = [string, string[], number, string, (string | null)[]?, (string | null)?, [string, string, number?][]?];
export type Block =
  | string
  | { h: string }
  | { words: [string, string][] }
  | { ex: { q: string; steps: string[]; a: string; hear?: [string, string, number?] } }
  | { slip: [string, string] }
  | { recap: string[] }
  | { check: Quiz }
  | { tip: string }
  | { steps: string[] }
  | { table: string[][] }
  | { go: [string, string][] }
  | { hear: [string, string, number?][] }
  | { st: string; clef?: 'treble' | 'bass' | 'grand'; key?: number; time?: [number, number]; beat?: number; step?: number; cap?: string }
  | { kb: [string, string]; cap?: string }
  | { circle: number; cap?: string }
  | { task: { ask: string; seq?: string; set?: string } }
  | (TabSpec & { cap?: string })
  | (GrooveSpec & { cap?: string })
  /** places elsewhere in Learn this puts to use: [reference (see placeOf in band.ts), why] */
  | { uses: [string, string][] }
  /** [artist, song, what to listen for, where that is from] */
  | { listen: [string, string, string, [string, string]?][] }
  | { try: string; tools?: Tool[] };

export interface Lesson {
  id: string;
  /** unit index */
  u: number;
  t: string;
  sum: string;
  mins: number;
  pre?: string[];
  body: Block[];
  quiz: Quiz[];
}

export const LESSONS = lessons as unknown as Lesson[];
export const UNITS = units as unknown as [string, string][];
/** [term, meaning, lesson id] */
export const GLOSSARY = glossary as unknown as [string, string, string][];
/** [topic, title, text, hear it, link] */
export const TIPS = tips as unknown as [string, string, string, [string, string, number?] | null, [string, string]?][];

export interface Rich {
  text: string;
  bold?: boolean;
  italic?: boolean;
}
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&nbsp;': '\u00a0' };

/** Lesson text uses only <b> and <em>. */
export function rich(html: string): Rich[] {
  const out: Rich[] = [];
  let bold = false;
  let italic = false;
  for (const part of html.split(/(<\/?(?:b|em)>)/)) {
    if (part === '<b>' || part === '</b>') bold = part === '<b>';
    else if (part === '<em>' || part === '</em>') italic = part === '<em>';
    else if (part) out.push({ text: part.replace(/&\w+;/g, (e) => ENTITIES[e] ?? e), ...(bold && { bold }), ...(italic && { italic }) });
  }
  return out;
}
export const plain = (html: string) => rich(html).map((r) => r.text).join('');

/** Every question a lesson can ask, for the daily review. */
export const lessonQuestions = (l: { quiz: Quiz[]; body?: Block[] }): Quiz[] => [...l.quiz, ...(l.body ?? []).flatMap((b) => (typeof b === 'object' && 'check' in b ? [b.check] : []))];

/** Lesson links were written for the old app's tabs; this is where each one lives now. */
export function linkTo(href: string): string {
  const [page, ...rest] = href.replace(/^#/, '').split('-');
  const id = rest.join('-');
  if (page === 'learn') return id ? `/learn/lesson/${id}` : '/learn';
  if (page === 'ear') return id ? `/learn/ear?drill=${id}` : '/learn/ear';
  return page === 'chords' ? '/play?tab=chords' : '/play';
}
