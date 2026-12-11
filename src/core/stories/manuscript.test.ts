import { describe, expect, it } from 'vitest';
import type { Act, StoryNode } from '../../db/stories';
import { appearances, goalProgress, manuscriptMarkdown, manuscriptText, manuscriptHtml, tensionPoints } from './manuscript';

const node = (p: Partial<StoryNode>): StoryNode => ({ id: p.title ?? 'x', storyId: 's', parentId: null, kind: 'section', role: '', title: 'x', mode: 'prose', prose: '', outline: [], words: 0, children: [], ...p });
const tree: StoryNode[] = [
  node({ kind: 'folder', title: 'Part one', children: [node({ title: 'Chapter 1', prose: 'Soap walks in.\n\nThe machine hums.' }), node({ title: 'Chapter 2', mode: 'outline', outline: [{ text: 'Sock goes missing', depth: 0 }, { text: 'Soap looks under it', depth: 1 }] })] }),
  node({ title: 'Epilogue', prose: 'Done <b>now</b>.' }),
];

describe('manuscript exports', () => {
  it('plain text puts headings over each section in reading order', () => {
    const txt = manuscriptText('The Long Wash', tree);
    expect(txt.indexOf('PART ONE')).toBeLessThan(txt.indexOf('Chapter 1'));
    expect(txt).toContain('Soap walks in.\n\nThe machine hums.');
    expect(txt).toContain('- Sock goes missing\n  - Soap looks under it');
    expect(txt.indexOf('Chapter 2')).toBeLessThan(txt.indexOf('Epilogue'));
  });
  it('markdown nests headings by folder depth', () => {
    const md = manuscriptMarkdown('The Long Wash', tree);
    expect(md).toMatch(/^# The Long Wash/);
    expect(md).toContain('## Part one');
    expect(md).toContain('### Chapter 1');
    expect(md).toContain('## Epilogue');
  });
  it('html escapes what was written', () => {
    const html = manuscriptHtml('A', tree);
    expect(html).toContain('Done &lt;b&gt;now&lt;/b&gt;.');
    expect(html).not.toContain('<b>now');
  });
});

describe('goal and tension', () => {
  it('goal progress caps at 1 and is 0 without a goal', () => {
    expect(goalProgress(500, 1000)).toBe(0.5);
    expect(goalProgress(5000, 1000)).toBe(1);
    expect(goalProgress(10, 0)).toBe(0);
  });
  it('the tension line runs across every act in order', () => {
    const acts: Act[] = [
      { id: 'a', storyId: 's', title: 'I', beats: [{ id: '1', actId: 'a', title: '', kind: 'setup', tension: 2, notes: '' }] },
      { id: 'b', storyId: 's', title: 'II', beats: [] },
      { id: 'c', storyId: 's', title: 'III', beats: [{ id: '2', actId: 'c', title: '', kind: 'climax', tension: 9, notes: '' }, { id: '3', actId: 'c', title: '', kind: 'resolution', tension: 3, notes: '' }] },
    ];
    expect(tensionPoints(acts)).toEqual([
      { beatId: '1', act: 0, x: 0, y: 0.2 },
      { beatId: '2', act: 2, x: 0.5, y: 0.9 },
      { beatId: '3', act: 2, x: 1, y: 0.3 },
    ]);
  });
});

describe('appearances', () => {
  it('finds a name as a whole word, ignoring case, with the line it is in', () => {
    const hits = appearances('Soap', tree);
    expect(hits.map((h) => h.title)).toEqual(['Chapter 1', 'Chapter 2']);
    expect(hits[0].snippet).toContain('Soap walks in.');
    expect(appearances('Soa', tree)).toEqual([]);
    expect(appearances('  ', tree)).toEqual([]);
  });
});
