/**
 * Release Kit: everything to post for one song, in one style. This decides
 * what to make (the hook, a card per part, the carousel, a story card, a
 * lyric video draft, a caption) from the song and the writer's choices.
 * Nothing here writes words: the caption only joins the writer's own title,
 * credits and hashtags.
 */
import type { CardSpec, Shape } from '../cards/spec';
import { parseSpec } from '../cards/spec';
import { sectionDisplayNames, type SectionWithLines, type SongDoc } from '../model';
import type { LookId } from '../video/types';

export interface KitChoices {
  hook: boolean;
  sections: boolean;
  carousel: boolean;
  story: boolean;
  video: boolean;
  caption: boolean;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface Kit {
  style: { presetId: string | null; spec: CardSpec | null };
  choices: KitChoices;
  hashtags: string;
  checklist: ChecklistItem[];
  postDate: string | null;
}

export interface KitItem {
  id: string;
  kind: 'card' | 'carousel' | 'story' | 'video' | 'caption';
  name: string;
  sectionId?: string;
  lineIds: string[];
  shape?: Shape;
}

const CHECKLIST: ChecklistItem[] = [
  { id: 'cards', label: 'Post the cards', done: false },
  { id: 'video', label: 'Post the video', done: false },
  { id: 'caption', label: 'Copy the caption', done: false },
  { id: 'story', label: 'Share to your story', done: false },
];

export function defaultKit(): Kit {
  return { style: { presetId: null, spec: null }, choices: { hook: true, sections: true, carousel: true, story: false, video: true, caption: true }, hashtags: '', checklist: CHECKLIST.map((c) => ({ ...c })), postDate: null };
}

export function parseKit(raw: unknown): Kit {
  const d = defaultKit();
  if (!raw || typeof raw !== 'object') return d;
  const o = raw as Record<string, unknown>;
  const choices = { ...d.choices };
  if (o.choices && typeof o.choices === 'object')
    for (const k of Object.keys(choices) as (keyof KitChoices)[]) {
      const v = (o.choices as Record<string, unknown>)[k];
      if (typeof v === 'boolean') choices[k] = v;
    }
  let checklist = d.checklist;
  if (Array.isArray(o.checklist)) {
    const items = o.checklist
      .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object' && typeof (c as Record<string, unknown>).id === 'string' && typeof (c as Record<string, unknown>).label === 'string')
      .map((c) => ({ id: String(c.id), label: String(c.label).slice(0, 80), done: c.done === true }));
    if (items.length) checklist = items;
  }
  const st = (o.style && typeof o.style === 'object' ? o.style : {}) as Record<string, unknown>;
  return {
    style: { presetId: typeof st.presetId === 'string' ? st.presetId : null, spec: st.spec && typeof st.spec === 'object' ? parseSpec(st.spec) : null },
    choices,
    hashtags: typeof o.hashtags === 'string' ? o.hashtags.slice(0, 500) : '',
    checklist,
    postDate: typeof o.postDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.postDate) ? o.postDate : null,
  };
}

const hasWords = (s: SectionWithLines) => s.lines.some((l) => l.text.trim());
const wordsOf = (s: SectionWithLines) => s.lines.map((l) => l.text.trim().toLowerCase()).filter(Boolean).join('\n');

/** The part that best stands for the song: the chorus, else the most repeated part, else the first with words. */
export function hookSection(doc: SongDoc): SectionWithLines | null {
  const withWords = doc.sections.filter(hasWords);
  if (!withWords.length) return null;
  const chorus = withWords.find((s) => s.kind === 'chorus');
  if (chorus) return chorus;
  let best: SectionWithLines | null = null;
  let bestN = 1;
  for (const s of withWords) {
    const n = withWords.filter((x) => wordsOf(x) === wordsOf(s)).length;
    if (n > bestN) {
      best = s;
      bestN = n;
    }
  }
  return best ?? withWords[0];
}

const lineIdsOf = (s: SectionWithLines) => s.lines.filter((l) => l.text.trim()).map((l) => l.id);

export function kitItems(doc: SongDoc, kit: Kit): KitItem[] {
  const hook = hookSection(doc);
  if (!hook) return [];
  const names = sectionDisplayNames(doc.sections);
  const hookName = names[doc.sections.indexOf(hook)];
  const c = kit.choices;
  const out: KitItem[] = [];
  if (c.hook) out.push({ id: 'hook', kind: 'card', name: `Hook (${hookName})`, sectionId: hook.id, lineIds: lineIdsOf(hook) });
  if (c.sections)
    doc.sections.forEach((s, i) => {
      if (hasWords(s)) out.push({ id: `section-${i}`, kind: 'card', name: names[i], sectionId: s.id, lineIds: lineIdsOf(s) });
    });
  if (c.carousel) out.push({ id: 'carousel', kind: 'carousel', name: 'All the lyrics (carousel)', lineIds: doc.sections.flatMap(lineIdsOf) });
  if (c.story) out.push({ id: 'story', kind: 'story', name: `Story (${hookName})`, sectionId: hook.id, lineIds: lineIdsOf(hook), shape: 'story' });
  if (c.video) out.push({ id: 'video', kind: 'video', name: `Lyric video of the ${hookName.toLowerCase()}`, sectionId: hook.id, lineIds: lineIdsOf(hook) });
  if (c.caption) out.push({ id: 'caption', kind: 'caption', name: 'Caption', lineIds: [] });
  return out;
}

export function videoLookFor(spec: CardSpec): LookId {
  switch (spec.text.font) {
    case 'serif':
    case 'display':
      return 'big';
    case 'hand':
      return 'hand';
    case 'mono':
      return 'mono';
    case 'grotesk':
      return 'clean';
    default:
      return 'bold';
  }
}

/** title — artist, the handle, then the writer's hashtags (each once, with #) */
export function captionText(doc: SongDoc, kit: Kit, artist: string, handle: string): string {
  const title = doc.song.title.trim() || 'Untitled';
  const lines = [artist.trim() ? `${title} — ${artist.trim()}` : title];
  if (handle.trim()) lines.push(handle.trim());
  const tags: string[] = [];
  for (const w of kit.hashtags.split(/[\s,]+/)) {
    const t = w.replace(/^#+/, '').trim();
    if (t && !tags.some((x) => x.toLowerCase() === t.toLowerCase())) tags.push(t);
  }
  if (tags.length) lines.push('', tags.map((t) => '#' + t).join(' '));
  return lines.join('\n');
}
