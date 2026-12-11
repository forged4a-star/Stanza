import { describe, expect, it } from 'vitest';
import type { ComicFull } from '../../db/comics';
import { comicScript, letteringList, pageWarnings, scriptHtml } from './script';

const comic = (manga = false): ComicFull => ({
  comic: { id: 'c', worldId: 'w', title: 'This is Soap #1', manga, notes: '', createdAt: 0, updatedAt: 0, deletedAt: null },
  pages: [
    {
      id: 'p1',
      comicId: 'c',
      notes: '',
      art: null,
      panels: [
        {
          id: 'a',
          pageId: 'p1',
          description: 'A laundromat at night.',
          shot: 'Wide',
          size: 'Half page',
          art: null,
          lines: [
            { id: 'l1', panelId: 'a', kind: 'caption', characterId: null, text: 'Tuesday.' },
            { id: 'l2', panelId: 'a', kind: 'dialogue', characterId: 'soap', text: 'Not again.' },
          ],
        },
        { id: 'b', pageId: 'p1', description: 'Close on the machine.', shot: '', size: '', art: null, lines: [{ id: 'l3', panelId: 'b', kind: 'sfx', characterId: null, text: 'THUNK' }] },
      ],
    },
    {
      id: 'p2',
      comicId: 'c',
      notes: 'Quiet page',
      art: null,
      panels: [{ id: 'c1', pageId: 'p2', description: '', shot: '', size: '', art: null, lines: [{ id: 'l4', panelId: 'c1', kind: 'thought', characterId: 'soap', text: 'Breathe.' }, { id: 'l5', panelId: 'c1', kind: 'dialogue', characterId: null, text: 'Hey!' }] }],
    },
  ],
});
const names = { soap: 'Soap' };

describe('comic script', () => {
  it('writes pages, numbered panels and numbered lettering in the standard layout', () => {
    expect(comicScript(comic(), names)).toBe(
      [
        'THIS IS SOAP #1',
        '2 pages · 3 panels',
        '',
        'PAGE 1 (2 panels)',
        '',
        'Panel 1',
        'Wide. Half page.',
        'A laundromat at night.',
        '1. CAPTION: Tuesday.',
        '2. SOAP: Not again.',
        '',
        'Panel 2',
        'Close on the machine.',
        '3. SFX: THUNK',
        '',
        'PAGE 2 (1 panel)',
        'Note: Quiet page',
        '',
        'Panel 1',
        '1. SOAP (thought): Breathe.',
        '2. UNNAMED: Hey!',
        '',
      ].join('\n')
    );
  });

  it('manga scripts say the reading order', () => {
    expect(comicScript(comic(true), names).split('\n').slice(0, 3)).toEqual(['THIS IS SOAP #1', '2 pages · 3 panels', 'Manga: read right to left']);
  });

  it('the lettering list groups every line by who says it, in page order', () => {
    expect(letteringList(comic(), names)).toBe(
      ['LETTERING: THIS IS SOAP #1', '', 'SOAP', '  1.1  Not again.', '  2.1  (thought) Breathe.', '', 'UNNAMED', '  2.1  Hey!', '', 'CAPTIONS', '  1.1  Tuesday.', '', 'SFX', '  1.2  THUNK', ''].join('\n')
    );
  });

  it('warns about busy pages and wordy panels', () => {
    const busy = Array.from({ length: 7 }, () => ({ words: 3 }));
    expect(pageWarnings(busy)).toEqual(['7 panels: busy for one page (most pages hold 4 to 6)']);
    expect(pageWarnings([{ words: 5 }, { words: 41 }])).toEqual(['Panel 2 has 41 words of lettering: hard to fit (aim for under 35)']);
    expect(pageWarnings([{ words: 10 }])).toEqual([]);
  });

  it('the printable script escapes text', () => {
    const c = comic();
    c.comic.title = 'A <b> & C';
    const html = scriptHtml(c, names);
    expect(html).toContain('A &lt;b&gt; &amp; C');
    expect(html).not.toContain('<b>');
  });
});
