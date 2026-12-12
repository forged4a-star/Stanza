import { describe, expect, it } from 'vitest';
import { planImport, type ImportTarget } from './importText';

const S = (id: string, title: string, prose = ''): ImportTarget => ({ id, title, prose });
const sections = [S('k', 'Kitchen', 'old kitchen text'), S('b', 'Bathing room', 'old bath'), S('d', 'The Death', 'same words here'), S('a', 'Aftermath', 'old after')];

describe('planImport', () => {
  it('splits pasted notes by section titles on their own lines and matches them', () => {
    const text = ['Kitchen', 'New kitchen line one.', '', 'New kitchen line two.', '', 'bathing room:', 'Fresh bath text.', '**The Death**', 'same words here', '# Aftermath', 'After it all.'].join('\n');
    const p = planImport(text, sections);
    expect(p.rows.map((r) => [r.kind, r.title])).toEqual([
      ['update', 'Kitchen'],
      ['update', 'Bathing room'],
      ['same', 'The Death'],
      ['update', 'Aftermath'],
    ]);
    const k = p.rows[0];
    expect(k.kind === 'update' && k.text).toBe('New kitchen line one.\n\nNew kitchen line two.');
    expect(k.kind === 'update' && [k.before, k.after]).toEqual([3, 8]);
    expect(p.missing).toEqual([]);
    expect(p.skipped).toBe('');
  });

  it('adds a markdown heading it does not know as a new section, and lists sections not in the paste', () => {
    const p = planImport('# Kitchen\nk2\n\n## Epilogue\nThe end.', sections);
    expect(p.rows.map((r) => [r.kind, r.title])).toEqual([
      ['update', 'Kitchen'],
      ['new', 'Epilogue'],
    ]);
    expect(p.missing).toEqual(['Bathing room', 'The Death', 'Aftermath']);
  });

  it('keeps text before the first title aside and ignores the story title and folder names', () => {
    const p = planImport('KEY EVENTS\n\nsome note to self\n\nPART ONE\n\nKitchen\nnew k', sections, { storyTitle: 'Key events', folders: ['Part one'] });
    expect(p.skipped).toBe('some note to self');
    expect(p.rows.map((r) => [r.kind, r.title])).toEqual([['update', 'Kitchen']]);
  });

  it('never empties a section when its title has no text under it', () => {
    const p = planImport('Kitchen\n\nBathing room\nnew bath', sections);
    expect(p.rows.map((r) => [r.kind, r.title])).toEqual([
      ['empty', 'Kitchen'],
      ['update', 'Bathing room'],
    ]);
  });

  it('matches repeated titles in order and adds the extra one', () => {
    const two = [S('s1', 'Scene', 'a'), S('s2', 'Scene', 'b')];
    const p = planImport('Scene\nA2\nScene\nB2\nScene\nC', two);
    expect(p.rows.map((r) => [r.kind, r.kind === 'new' ? null : r.nodeId])).toEqual([
      ['update', 's1'],
      ['update', 's2'],
      ['new', null],
    ]);
  });

  it('finds no titles in plain prose and changes nothing', () => {
    const p = planImport('Just a paragraph about a kitchen.\nAnother line.', sections);
    expect(p.rows).toEqual([]);
    expect(p.skipped).toContain('Just a paragraph');
  });

  it('handles Windows line endings and trailing spaces', () => {
    const p = planImport('Kitchen  \r\nnew text\r\n', sections);
    expect(p.rows[0]).toMatchObject({ kind: 'update', text: 'new text' });
  });
});
