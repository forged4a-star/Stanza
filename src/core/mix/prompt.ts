/** A prompt to take to any AI app, and reading the words that come back. */
import { importLyrics } from '../lyrics/importText';
import { normLine } from '../lyrics/timeline';
import { sectionDisplayNames, type SectionKind, type SectionWithLines } from '../model';
import { textHeadings } from '../song/repeats';
import type { Heart, Note } from './coach';
import type { Look } from './look';

export interface Brief {
  sections: SectionWithLines[];
  heart: Heart | null;
  /** the one spot you asked about, if you came from there */
  spot?: string;
  lesson: { title: string; idea: string };
  /** what was measured */
  notes: Note[];
}

export const draftText = (sections: SectionWithLines[]): string => {
  const heads = textHeadings(sections);
  return sections
    .map((s, i) => ({ head: heads[i], lines: s.lines.map((l) => l.text.trim()).filter(Boolean) }))
    .filter((s) => s.lines.length)
    .map((s) => [s.head, ...s.lines].join('\n'))
    .join('\n\n');
};

export function promptFor({ sections, heart, spot, lesson, notes }: Brief): string {
  return [
    'Be my songwriting coach for the draft below. I write the lines. You help me hear it the way a listener would.',
    `What I’m practicing: ${lesson.title}. ${lesson.idea}`,
    `MY DRAFT\n\n${draftText(sections)}`,
    ...(heart ? [`The line that matters most to me: “${heart.text}”`] : []),
    ...(notes.length ? [`What my writing app counted (facts, not opinions):\n${notes.map((n) => `- ${n.where}: ${n.found}`).join('\n')}`] : []),
    `How to coach me:
- One note at a time. Point at one spot, say what a listener would feel there, and ask me to try something. Then wait for me.
- If something is unusual, ask if it’s on purpose before you call it a problem.
- If a strange line sticks, tell me to keep it. Don’t smooth it out.
- Keep the meaning and how I sound. The goal is something a first-time listener can hold on to.
- Don’t write lines for me unless I ask. When I ask, offer the smallest change that works.
- Be honest. No scores and no empty praise.`,
    `When I say “done”, send me the whole song as it stands, using only words I agreed to. Put each part’s name in square brackets on its own line, like [Verse 1], with no empty lines inside a part and nothing before or after the song.`,
    spot ? `Start with this spot: ${spot}` : 'Start with your first note.',
  ].join('\n\n');
}

/** The other half of the analyzer: what counting can't do. An opinion, and it has to say so. */
export function opinionFor(sections: SectionWithLines[], look: Look): string {
  return [
    'Listen to the song below like someone hearing it for the first time, then tell me honestly what you hear. I write the lines. Don’t rewrite anything.',
    `MY SONG\n\n${draftText(sections)}`,
    `What my writing app counted (facts, not opinions):
- ${look.heard} lines are sung, and ${look.fresh} of them are different.
${look.parts.map((p) => `- ${p.name}: ${p.lines} ${p.lines === 1 ? 'line' : 'lines'}, about ${p.syllables} syllables each, end sounds ${p.rhyme} (a dot has no partner)`).join('\n')}${look.notes.map((n) => `\n- ${n.where}: ${n.found}`).join('')}`,
    `What I want from you, in this order, a few sentences each. Start each one with “My opinion:”.
1. What you think it’s about, and the line that told you. If you can’t tell, say so.
2. The line you’d remember tomorrow, and why.
3. Where you stopped listening, if you did.
4. The strangest line. If it sticks, tell me to keep it.
5. The one thing holding it back most. Point at the exact spot.`,
    `Rules:
- Say what’s going on before you say what to do about it.
- If something is unusual, ask if it’s on purpose before you call it a problem.
- No score, no guess about whether it would be a hit, and no empty praise.
- You can only see the words. Don’t judge a tune you haven’t heard.
- Don’t quote other people’s lyrics, and don’t make up facts about other songs.`,
    'Then stop and wait for me. If I want to work on it, take one spot at a time. Don’t write lines unless I ask, and then offer the smallest change that works.',
    'When I say “done”, send me the whole song as it stands, using only words I agreed to. Put each part’s name in square brackets on its own line, like [Verse 1], with no empty lines inside a part and nothing before or after the song.',
  ].join('\n\n');
}

export interface Part {
  kind: SectionKind;
  label: string;
  name: string;
  /** the part of the song it replaces, or null for a new one */
  into: string | null;
  lines: { text: string; isNew: boolean }[];
}

/** Words pasted back in, matched to the parts of the song by name, then by order. */
export function readBack(raw: string, sections: SectionWithLines[]): Part[] {
  const plain = raw
    .replace(/\r/g, '')
    .replace(/^[ \t]*```.*\n?/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    // a gap under a part's name would cut the name off from its words
    .replace(/^([ \t]*\[[^\]\n]+\][ \t]*)\n(?:[ \t]*\n)+/gm, '$1\n');
  const got = importLyrics(plain).sections;
  const headed = got.filter((s) => s.why === 'header').length;
  const named = headed > 0;
  // the names as they were written: "Verse 2" on its own must still mean the second verse
  const said = [...plain.matchAll(/^[ \t]*\[([^\]\n]+)\][^\n]*\n(?=[ \t]*[^\s[])/gm)].map((m) => m[1].replace(/\s*[x×]\s*\d+\s*$/i, '').trim().toLowerCase());
  const parts: { kind: SectionKind; label: string; said: string | null; lines: string[] }[] = [];
  let h = 0;
  for (const s of got) {
    // with named parts, words before the first name are the AI talking; an unnamed bit after one belongs to it
    if (named && s.why !== 'header') parts[parts.length - 1]?.lines.push(...s.lines.map((l) => l.text));
    else parts.push({ kind: s.kind, label: s.label, said: named && said.length === headed ? said[h++] : null, lines: s.lines.map((l) => l.text) });
  }
  const full = parts.map((p) => ({ ...p, lines: p.lines.map((l) => l.trim()).filter(Boolean) })).filter((p) => p.lines.length);
  const names = sectionDisplayNames(sections);
  const theirs = sectionDisplayNames(full);
  const used = new Set<string>();
  const have = new Set(sections.flatMap((s) => s.lines.map((l) => normLine(l.text))));
  const take = (i: number) => (i >= 0 && !used.has(sections[i].id) ? (used.add(sections[i].id), sections[i].id) : null);
  // by name first, so an unnamed match can't take a named part's place
  const into = full.map((p, i) => take(names.findIndex((m) => m.toLowerCase() === (p.said ?? theirs[i].toLowerCase()))));
  return full.map((p, i) => {
    // a part with a number of its own that the song doesn't have is a new part, not a stand-in for another
    const to = into[i] ?? (Number(/\d+$/.exec(p.said ?? '')?.[0] ?? 1) > 1 ? null : take(sections.findIndex((s) => s.kind === p.kind && s.label === p.label && !used.has(s.id))));
    return { kind: p.kind, label: p.label, name: names[sections.findIndex((s) => s.id === to)] ?? theirs[i], into: to, lines: p.lines.map((text) => ({ text, isNew: !have.has(normLine(text)) })) };
  });
}

/** New words for a part, with its empty lines left where they were: a sung line with no words yet still has its tape. */
export function withGaps(old: string[], words: string[]): string[] {
  const out: string[] = [];
  let k = 0;
  for (const l of old) {
    if (l.trim()) {
      if (k < words.length) out.push(words[k++]);
    } else out.push(l);
  }
  return [...out, ...words.slice(k)];
}
