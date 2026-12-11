import { describe, expect, it } from 'vitest';
import type { SectionKind, SectionWithLines, SongDoc } from '../model';
import { newProject } from './types';
import { consecutive, reconcile, videoLines } from './lyrics';

let n = 0;
function sec(kind: SectionKind, lines: string[]): SectionWithLines {
  const id = `s${n++}`;
  return { id, songId: 'x', kind, label: '', sort: n, collapsed: false, feeling: '', intensity: null, bars: [], melody: [], lines: lines.map((t, i) => ({ id: `${id}l${i}`, sectionId: id, sort: i, text: t, locked: false, alts: [], chords: [] })) };
}
const doc = (sections: SectionWithLines[]): SongDoc => ({
  song: { id: 'x', title: 'T', folderId: null, status: 'draft', pinned: false, tags: [], key: null, bpm: 90, timeSig: [4, 4], capo: 0, createdAt: 0, updatedAt: 0, openedAt: 0, deletedAt: null },
  sections,
});

describe('videoLines', () => {
  it('skips blank lines and keeps song order', () => {
    const v = sec('verse', ['one', '', 'two']);
    const c = sec('chorus', ['three']);
    const lines = videoLines(doc([v, c]), [c.id, v.id]);
    expect(lines.map((l) => l.text)).toEqual(['one', 'two', 'three']);
    expect(lines[2].sectionId).toBe(c.id);
  });
  it('words carry syllable counts', () => {
    const v = sec('verse', ['beautiful day']);
    expect(videoLines(doc([v]), [v.id])[0].words).toEqual([
      { text: 'beautiful', syllables: 3 },
      { text: 'day', syllables: 1 },
    ]);
  });
});

describe('consecutive', () => {
  it('is true for a run of sections and false with a gap', () => {
    const v1 = sec('verse', ['a']);
    const ch = sec('chorus', ['b']);
    const v2 = sec('verse', ['c']);
    const d = doc([v1, ch, v2]);
    expect(consecutive(d, [v1.id, ch.id])).toBe(true);
    expect(consecutive(d, [ch.id, v1.id])).toBe(true);
    expect(consecutive(d, [v1.id, v2.id])).toBe(false);
    expect(consecutive(d, [])).toBe(false);
  });
});

describe('reconcile', () => {
  const v = sec('verse', ['and I fall', 'back again']);
  const lines = videoLines(doc([v]), [v.id]);
  const timed = () => {
    const p = newProject('x', 't', 1);
    p.sectionIds = [v.id];
    p.lines = lines.map((l) => ({ lineId: l.lineId, text: l.text, intensity: 50 }));
    p.timings = [
      { lineId: lines[0].lineId, word: 0, start: 0, end: 0.3 },
      { lineId: lines[1].lineId, word: 0, start: 1, end: 1.3 },
    ];
    p.words = [{ lineId: lines[1].lineId, word: 0, accent: 'grow' }];
    return p;
  };
  it('keeps unchanged lines', () => {
    const r = reconcile(timed(), lines);
    expect(r.timings).toHaveLength(2);
    expect(r.lines.every((l) => !l.untimed)).toBe(true);
  });
  it('flags an edited line and drops its timings and word settings', () => {
    const edited = lines.map((l, i) => (i === 1 ? { ...l, text: 'back once more', words: [{ text: 'back', syllables: 1 }, { text: 'once', syllables: 1 }, { text: 'more', syllables: 1 }] } : l));
    const r = reconcile(timed(), edited);
    expect(r.lines[1].untimed).toBe(true);
    expect(r.lines[1].text).toBe('back once more');
    expect(r.timings.map((t) => t.lineId)).toEqual([lines[0].lineId]);
    expect(r.words).toEqual([]);
    expect(r.lines[1].intensity).toBe(50);
  });
  it('adds new lines as untimed and removes lines that are gone', () => {
    const extra = { lineId: 'new', sectionId: v.id, text: 'a new line', words: [{ text: 'a', syllables: 1 }] };
    const r = reconcile(timed(), [lines[0], extra]);
    expect(r.lines.map((l) => [l.lineId, !!l.untimed])).toEqual([[lines[0].lineId, false], ['new', true]]);
    expect(r.timings.every((t) => t.lineId !== lines[1].lineId)).toBe(true);
  });
  it('ignores case and punctuation changes', () => {
    const p = timed();
    p.lines[0].text = 'And I fall!';
    const r = reconcile(p, lines);
    expect(r.lines[0].untimed).toBeFalsy();
    expect(r.timings).toHaveLength(2);
  });
});
