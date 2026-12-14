import { describe, expect, it } from 'vitest';
import { looksLikeAlbum, splitAlbum } from './album';

const DRAFT = `**Track 1**
**Kitchen Light**

[Verse 1]
morning on the tiles
kettle in the hum

*spoken, close to the mic*

[Chorus]
leave the light on
leave the light on

[Bridge]
[Not yet written]

---

### Track 2: Bathing Room

steam on the mirror
writing your name

hold it, hold it
till the water runs cold

steam on the mirror again
nobody came

hold it, hold it
till the water runs cold

---

Track 3
The Death

[Verse]
*whispered*
quiet now
[Chorus]
[Not yet written]
`;

describe('splitAlbum', () => {
  it('splits a pasted album into tracks with numbers and titles', () => {
    const a = splitAlbum(DRAFT);
    expect(a.map((t) => [t.number, t.title])).toEqual([
      [1, 'Kitchen Light'],
      [2, 'Bathing Room'],
      [3, 'The Death'],
    ]);
  });

  it('keeps stage notes out of the lyrics and in the section feeling', () => {
    const [one] = splitAlbum(DRAFT);
    expect(one.sections.map((s) => [s.kind, s.lines.map((l) => l.text)])).toEqual([
      ['verse', ['morning on the tiles', 'kettle in the hum']],
      ['chorus', ['leave the light on', 'leave the light on']],
      ['bridge', []],
    ]);
    expect(one.sections[0].feeling).toBe('spoken, close to the mic');
    const all = JSON.stringify(one.sections.map((s) => s.lines));
    expect(all).not.toMatch(/spoken|Not yet written|\u0001/);
  });

  it('keeps a placeholder as an empty section that says it is not written yet', () => {
    const [one, , three] = splitAlbum(DRAFT);
    expect(one.sections[2]).toMatchObject({ kind: 'bridge', lines: [], feeling: 'Not yet written' });
    expect(three.sections.map((s) => [s.kind, s.lines.map((l) => l.text), s.feeling])).toEqual([
      ['verse', ['quiet now'], 'whispered'],
      ['chorus', [], 'Not yet written'],
    ]);
    expect(one.placeholders).toBe(1);
  });

  it('labels unmarked repeats as a chorus, like the single-song import', () => {
    const two = splitAlbum(DRAFT)[1];
    expect(two.sections.map((s) => s.kind)).toEqual(['verse', 'chorus', 'verse', 'chorus']);
  });

  it('splits on Track lines even without --- between them', () => {
    const a = splitAlbum('Track 1 - One\nline a\n\nTrack 2 - Two\nline b');
    expect(a.map((t) => [t.number, t.title, t.sections.flatMap((s) => s.lines.map((l) => l.text))])).toEqual([
      [1, 'One', ['line a']],
      [2, 'Two', ['line b']],
    ]);
  });

  it('takes a first line followed by a blank line as the title when there is no Track line', () => {
    const a = splitAlbum('Night Drive\n\nheadlights on\nwet road\n---\nGarden\n\nroses');
    expect(a.map((t) => [t.number, t.title])).toEqual([
      [null, 'Night Drive'],
      [null, 'Garden'],
    ]);
  });

  it('ignores an album heading before the first track and empty chunks', () => {
    const a = splitAlbum('# This is Soap (album draft)\n\n---\n\nTrack 1: Kitchen Light\nla la\n\n---\n\n---');
    expect(a.map((t) => t.title)).toEqual(['Kitchen Light']);
  });

  it('tells an album from a single song', () => {
    expect(looksLikeAlbum(DRAFT)).toBe(true);
    expect(looksLikeAlbum('Track 1: Only one\nla la')).toBe(true);
    expect(looksLikeAlbum('[Verse]\nla la\n\n[Chorus]\noh')).toBe(false);
  });
});
