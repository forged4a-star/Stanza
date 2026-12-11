import { describe, expect, it } from 'vitest';
import { openTestDb } from '../test/nodeDb';
import * as c from './comics';
import { createWorld, OPEN_WORLD } from './worlds';

describe('comics', () => {
  it('a new comic starts with page 1 holding panel 1, in its world', async () => {
    const db = await openTestDb();
    const w = await createWorld(db, { name: 'Soap' });
    const comic = await c.createComic(db, { world: w.id, title: '  Issue 1 ' });
    expect(comic.title).toBe('Issue 1');
    const full = await c.loadComic(db, comic.id);
    expect(full!.pages).toHaveLength(1);
    expect(full!.pages[0].panels).toHaveLength(1);
    expect(await c.listComics(db, w.id)).toMatchObject([{ id: comic.id, pages: 1, panels: 1 }]);
    expect(await c.listComics(db, OPEN_WORLD)).toEqual([]);
  });

  it('pages and panels keep their order through add, move and duplicate', async () => {
    const db = await openTestDb();
    const comic = await c.createComic(db, { world: OPEN_WORLD, title: 'A' });
    let full = (await c.loadComic(db, comic.id))!;
    const p1 = full.pages[0];
    await c.updatePanel(db, p1.panels[0].id, { description: 'Wide street' });
    const p2 = await c.addPage(db, comic.id);
    await c.updatePage(db, p2.id, { notes: 'second' });
    const p15 = await c.addPage(db, comic.id, p1.id);
    await c.updatePage(db, p15.id, { notes: 'between' });
    full = (await c.loadComic(db, comic.id))!;
    expect(full.pages.map((p) => p.notes)).toEqual(['', 'between', 'second']);
    await c.movePage(db, p2.id, -1);
    full = (await c.loadComic(db, comic.id))!;
    expect(full.pages.map((p) => p.notes)).toEqual(['', 'second', 'between']);
    const copy = await c.duplicatePage(db, p1.id);
    full = (await c.loadComic(db, comic.id))!;
    expect(full.pages[1].id).toBe(copy.id);
    expect(full.pages[1].panels[0].description).toBe('Wide street');
    expect(full.pages[1].panels[0].id).not.toBe(p1.panels[0].id);
  });

  it('lines belong to a panel in order, with a character for dialogue', async () => {
    const db = await openTestDb();
    const comic = await c.createComic(db, { world: OPEN_WORLD, title: 'A' });
    const panel = (await c.loadComic(db, comic.id))!.pages[0].panels[0];
    const a = await c.addLine(db, panel.id, 'dialogue', 'char1');
    await c.updateLine(db, a.id, { text: 'Hello.' });
    const b = await c.addLine(db, panel.id, 'sfx');
    await c.updateLine(db, b.id, { text: 'BANG' });
    await c.moveLine(db, b.id, -1);
    const lines = (await c.loadComic(db, comic.id))!.pages[0].panels[0].lines;
    expect(lines.map((l) => [l.kind, l.text, l.characterId])).toEqual([
      ['sfx', 'BANG', null],
      ['dialogue', 'Hello.', 'char1'],
    ]);
  });

  it('split moves a panel and everything after it onto a new page', async () => {
    const db = await openTestDb();
    const comic = await c.createComic(db, { world: OPEN_WORLD, title: 'A' });
    const page = (await c.loadComic(db, comic.id))!.pages[0];
    const second = await c.addPanel(db, page.id);
    const third = await c.addPanel(db, page.id);
    await c.updatePanel(db, third.id, { description: 'three' });
    await c.splitPage(db, page.id, second.id);
    const full = (await c.loadComic(db, comic.id))!;
    expect(full.pages.map((p) => p.panels.length)).toEqual([1, 2]);
    expect(full.pages[1].panels[1].description).toBe('three');
  });

  it('deleting a page or panel can be undone, and a deleted comic leaves the list', async () => {
    const db = await openTestDb();
    const comic = await c.createComic(db, { world: OPEN_WORLD, title: 'A' });
    const page2 = await c.addPage(db, comic.id);
    await c.deletePage(db, page2.id);
    expect((await c.loadComic(db, comic.id))!.pages).toHaveLength(1);
    await c.restorePage(db, page2.id);
    expect((await c.loadComic(db, comic.id))!.pages).toHaveLength(2);
    const panel = (await c.loadComic(db, comic.id))!.pages[0].panels[0];
    await c.deletePanel(db, panel.id);
    expect((await c.loadComic(db, comic.id))!.pages[0].panels).toHaveLength(0);
    await c.restorePanel(db, panel.id);
    expect((await c.loadComic(db, comic.id))!.pages[0].panels).toHaveLength(1);
    await c.deleteComic(db, comic.id);
    expect(await c.listComics(db, OPEN_WORLD)).toEqual([]);
    await c.restoreComic(db, comic.id);
    expect(await c.listComics(db, OPEN_WORLD)).toHaveLength(1);
  });

  it('art is a stored file name on a page or panel, and can be cleared', async () => {
    const db = await openTestDb();
    const comic = await c.createComic(db, { world: OPEN_WORLD, title: 'A', manga: true });
    const page = (await c.loadComic(db, comic.id))!.pages[0];
    await c.updatePage(db, page.id, { art: 'p.png' });
    await c.updatePanel(db, page.panels[0].id, { art: 'x.png' });
    let full = (await c.loadComic(db, comic.id))!;
    expect(full.comic.manga).toBe(true);
    expect(full.pages[0].art).toBe('p.png');
    expect(full.pages[0].panels[0].art).toBe('x.png');
    expect(await c.artFiles(db)).toEqual(expect.arrayContaining(['p.png', 'x.png']));
    await c.updatePanel(db, page.panels[0].id, { art: null });
    full = (await c.loadComic(db, comic.id))!;
    expect(full.pages[0].panels[0].art).toBeNull();
  });

  it('every change bumps the comic so it sorts first and syncs as newer', async () => {
    const db = await openTestDb();
    const a = await c.createComic(db, { world: OPEN_WORLD, title: 'A' });
    await new Promise((r) => setTimeout(r, 5));
    const b = await c.createComic(db, { world: OPEN_WORLD, title: 'B' });
    await new Promise((r) => setTimeout(r, 5));
    const panel = (await c.loadComic(db, a.id))!.pages[0].panels[0];
    await c.updatePanel(db, panel.id, { description: 'x' });
    expect((await c.listComics(db, OPEN_WORLD)).map((x) => x.id)).toEqual([a.id, b.id]);
  });
});
