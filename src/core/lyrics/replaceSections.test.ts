import { expect, it } from 'vitest';
import type { SongDoc } from '../model';
import { importLyrics } from './importText';
import { replaceSections } from './replaceSections';

const line = (id: string, sectionId: string, text: string, sort: number) => ({ id, sectionId, sort, text, locked: id === 'l2', alts: id === 'l2' ? ['x'] : [], chords: id === 'l2' ? [{ pos: 0, chord: 'C' }] : [] });
const sec = (id: string, kind: string, texts: [string, string][]) => ({ id, songId: 's', kind, label: '', sort: 0, collapsed: false, feeling: 'low', intensity: 2, bars: [{ chords: ['Am'] }], melody: [], lines: texts.map(([l, t], i) => line(l, id, t, i)) });
const doc = { song: { id: 's', title: 'T' }, sections: [sec('v', 'verse', [['l1', 'old words here'], ['l2', 'this line stays']]), sec('c', 'chorus', [['l3', 'la la la']]), sec('b', 'bridge', [['l4', 'gone']])] } as unknown as SongDoc;

it('puts the new words in, and keeps what belongs to each part', () => {
  let n = 0;
  const out = replaceSections(doc, importLyrics('[Verse]\nthis line stays\nnew words here\n\n[Chorus]\nna na na\n\n[Verse 2]\nmore').sections, () => `n${n++}`);
  expect(out.map((s) => s.kind)).toEqual(['verse', 'chorus', 'verse']);
  expect(out[0]).toMatchObject({ id: 'v', feeling: 'low', bars: [{ chords: ['Am'] }] });
  expect(out[0].lines.map((l) => l.text)).toEqual(['this line stays', 'new words here']);
  expect(out[0].lines[0]).toMatchObject({ id: 'l2', locked: true, alts: ['x'], chords: [{ chord: 'C' }] });
  expect(out[0].lines[1]).toMatchObject({ locked: false, chords: [] });
  expect(out[1].id).toBe('c');
  expect(out[2]).toMatchObject({ feeling: '', bars: [] });
  expect(out.flatMap((s) => s.lines.map((l) => l.id)).length).toBe(new Set(out.flatMap((s) => s.lines.map((l) => l.id))).size);
});
