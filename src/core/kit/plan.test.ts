import { describe, expect, it } from 'vitest';
import { DEFAULT_SPEC } from '../cards/spec';
import type { SectionKind, SectionWithLines, SongDoc } from '../model';
import { captionText, defaultKit, hookSection, kitItems, parseKit, videoLookFor } from './plan';

let n = 0;
function sec(kind: SectionKind, lines: string[]): SectionWithLines {
  const id = `s${n++}`;
  return { id, songId: 'x', kind, label: '', sort: n, collapsed: false, feeling: '', intensity: null, bars: [], melody: [], lines: lines.map((t, i) => ({ id: `${id}l${i}`, sectionId: id, sort: i, text: t, locked: false, alts: [], chords: [] })) };
}
const doc = (sections: SectionWithLines[], title = 'Night Drive'): SongDoc => ({
  song: { id: 'x', title, folderId: null, status: 'draft', pinned: false, tags: [], key: 'Em', bpm: 96, timeSig: [4, 4], capo: 0, createdAt: 0, updatedAt: 0, openedAt: 0, deletedAt: null },
  sections,
});

describe('hookSection', () => {
  it('prefers the chorus with words', () => {
    const d = doc([sec('verse', ['a']), sec('chorus', []), sec('chorus', ['hook line']), sec('verse', ['b'])]);
    expect(hookSection(d)!.lines[0].text).toBe('hook line');
  });
  it('without a chorus, the most repeated part', () => {
    const d = doc([sec('verse', ['one']), sec('custom', ['again and again']), sec('verse', ['two']), sec('custom', ['Again and again '])]);
    expect(hookSection(d)!.lines[0].text).toBe('again and again');
  });
  it('otherwise the first part with words; none for an empty song', () => {
    expect(hookSection(doc([sec('verse', ['']), sec('verse', ['first words'])]))!.lines[0].text).toBe('first words');
    expect(hookSection(doc([sec('verse', [''])]))).toBeNull();
  });
});

describe('kitItems', () => {
  const d = doc([sec('verse', ['v1 a', 'v1 b']), sec('chorus', ['c a', 'c b']), sec('verse', ['', '']), sec('bridge', ['br'])]);
  it('the default kit: hook card, a card per part with words, the carousel, video and caption', () => {
    const items = kitItems(d, defaultKit());
    expect(items.map((i) => i.kind)).toEqual(['card', 'card', 'card', 'card', 'carousel', 'video', 'caption']);
    expect(items[0].name).toMatch(/Hook/);
    expect(items[0].lineIds).toEqual(d.sections[1].lines.map((l) => l.id));
    expect(items.filter((i) => i.id.startsWith('section-')).map((i) => i.name)).toEqual(['Verse 1', 'Chorus', 'Bridge']);
    expect(items.find((i) => i.kind === 'carousel')!.lineIds).toHaveLength(5);
  });
  it('choices switch items off and the story card on', () => {
    const k = defaultKit();
    const items = kitItems(d, { ...k, choices: { ...k.choices, sections: false, carousel: false, video: false, caption: false, story: true } });
    expect(items.map((i) => [i.kind, i.shape ?? null])).toEqual([
      ['card', null],
      ['story', 'story'],
    ]);
  });
  it('an empty song has nothing to make', () => {
    expect(kitItems(doc([sec('verse', [''])]), defaultKit())).toEqual([]);
  });
});

describe('videoLookFor', () => {
  it('matches the video look to the card font', () => {
    expect(videoLookFor({ ...DEFAULT_SPEC, text: { ...DEFAULT_SPEC.text, font: 'serif' } })).toBe('big');
    expect(videoLookFor({ ...DEFAULT_SPEC, text: { ...DEFAULT_SPEC.text, font: 'hand' } })).toBe('hand');
    expect(videoLookFor({ ...DEFAULT_SPEC, text: { ...DEFAULT_SPEC.text, font: 'mono' } })).toBe('mono');
    expect(videoLookFor({ ...DEFAULT_SPEC, text: { ...DEFAULT_SPEC.text, font: 'grotesk' } })).toBe('clean');
    expect(videoLookFor({ ...DEFAULT_SPEC, text: { ...DEFAULT_SPEC.text, font: 'sans' } })).toBe('bold');
  });
});

describe('captionText', () => {
  const d = doc([sec('verse', ['words'])]);
  it('joins the title, credits and the writer’s hashtags, nothing invented', () => {
    const t = captionText(d, { ...defaultKit(), hashtags: 'newmusic, #songwriter  indie #newmusic' }, 'Sam Rivers', '@samr');
    expect(t).toBe('Night Drive — Sam Rivers\n@samr\n\n#newmusic #songwriter #indie');
  });
  it('leaves out what is empty', () => {
    expect(captionText(d, defaultKit(), '', '')).toBe('Night Drive');
    expect(captionText(doc([], ''), defaultKit(), '', '')).toBe('Untitled');
  });
});

describe('parseKit', () => {
  it('garbage gives the default; valid parts are kept', () => {
    expect(parseKit(null)).toEqual(defaultKit());
    expect(parseKit({ choices: 'x', checklist: 5 })).toEqual(defaultKit());
    const k = parseKit({ hashtags: '#a', choices: { hook: false, story: true }, checklist: [{ id: 'cards', label: 'Post the cards', done: true }, { id: 'mine', label: 'Send to radio', done: false }, { nope: 1 }], postDate: '2026-12-24', style: { presetId: 'neon-a.synth', spec: null } });
    expect(k.hashtags).toBe('#a');
    expect(k.choices.hook).toBe(false);
    expect(k.choices.story).toBe(true);
    expect(k.choices.carousel).toBe(true);
    expect(k.checklist.map((c) => [c.id, c.done])).toEqual([
      ['cards', true],
      ['mine', false],
    ]);
    expect(k.postDate).toBe('2026-12-24');
    expect(k.style.presetId).toBe('neon-a.synth');
  });
});
