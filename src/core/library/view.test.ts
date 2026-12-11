import { describe, expect, it } from 'vitest';
import { boardColumns, DEFAULT_LIBRARY, groupSongs, nextStatus, normalizeLibraryPrefs, progressScore, sortSongs, type ListItemLike } from './view';

const item = (title: string, o: Partial<ListItemLike> = {}): ListItemLike => ({
  id: title || 'x' + Math.random(),
  title,
  status: 'idea',
  folderId: null,
  updatedAt: 0,
  createdAt: 0,
  pinned: false,
  progress: { lines: 0, chordSections: 0, melodySections: 0, takes: 0 },
  ...o,
});

describe('sortSongs', () => {
  it('recent: last edited first, pinned on top', () => {
    const r = sortSongs([item('a', { updatedAt: 1 }), item('b', { updatedAt: 3 }), item('c', { updatedAt: 2, pinned: true })], 'recent');
    expect(r.map((x) => x.title)).toEqual(['c', 'b', 'a']);
  });
  it('title: A–Z ignoring case, untitled last', () => {
    expect(sortSongs([item('banana'), item(''), item('Apple'), item('cherry')], 'title').map((x) => x.title)).toEqual(['Apple', 'banana', 'cherry', '']);
  });
  it('newest: created most recently first', () => {
    expect(sortSongs([item('a', { createdAt: 1 }), item('b', { createdAt: 5 })], 'newest').map((x) => x.title)).toEqual(['b', 'a']);
  });
  it('progress: most finished first, ties by recent edit', () => {
    const done = { lines: 8, chordSections: 2, melodySections: 2, takes: 1 };
    const r = sortSongs([item('a', { updatedAt: 1 }), item('b', { progress: done }), item('c', { updatedAt: 9 })], 'progress');
    expect(r.map((x) => x.title)).toEqual(['b', 'c', 'a']);
    expect(progressScore(done)).toBeGreaterThan(progressScore(item('').progress));
  });
  it('does not change the list it was given', () => {
    const list = [item('b'), item('a')];
    sortSongs(list, 'title');
    expect(list.map((x) => x.title)).toEqual(['b', 'a']);
  });
});

describe('groupSongs and the board', () => {
  const list = [item('a', { status: 'finished', folderId: 'f1' }), item('b', { status: 'idea' }), item('c', { status: 'idea', folderId: 'f2' })];
  const folders = [{ id: 'f1', name: 'Album' }, { id: 'f2', name: 'B-sides' }];
  it('by status: idea, draft, finished; empty groups dropped', () => {
    const g = groupSongs(list, 'status', folders);
    expect(g.map((x) => x.title)).toEqual(['Ideas', 'Finished']);
    expect(g[0].items.map((x) => x.title)).toEqual(['b', 'c']);
  });
  it('by folder: folder names in order, No folder last', () => {
    expect(groupSongs(list, 'folder', folders).map((x) => x.title)).toEqual(['Album', 'B-sides', 'No folder']);
  });
  it('none: one group with everything', () => {
    const g = groupSongs(list, 'none', folders);
    expect(g).toHaveLength(1);
    expect(g[0].items).toHaveLength(3);
  });
  it('the board always has three columns', () => {
    const b = boardColumns([item('x', { status: 'draft' })]);
    expect(b.map((c) => c.status)).toEqual(['idea', 'draft', 'finished']);
    expect(b[1].items).toHaveLength(1);
    expect(b[0].items).toHaveLength(0);
  });
  it('status cycles idea → draft → finished → idea', () => {
    expect(nextStatus('idea')).toBe('draft');
    expect(nextStatus('draft')).toBe('finished');
    expect(nextStatus('finished')).toBe('idea');
  });
});

describe('library prefs', () => {
  it('garbage gives the defaults', () => {
    expect(normalizeLibraryPrefs(null)).toEqual(DEFAULT_LIBRARY);
    expect(normalizeLibraryPrefs({ view: 'cube', sort: 7, group: 'x', saved: 'no' })).toEqual(DEFAULT_LIBRARY);
  });
  it('keeps valid choices and valid saved views, at most 20', () => {
    const saved = Array.from({ length: 25 }, (_, i) => ({ id: `v${i}`, name: `View ${i}`, query: '', status: 'draft', tag: null, folder: 'all', view: 'grid', sort: 'title', group: 'none' }));
    const p = normalizeLibraryPrefs({ view: 'board', sort: 'title', group: 'status', saved: [...saved, { name: 5 }] });
    expect(p.view).toBe('board');
    expect(p.sort).toBe('title');
    expect(p.group).toBe('status');
    expect(p.saved).toHaveLength(20);
    expect(p.saved[0].status).toBe('draft');
  });
});
