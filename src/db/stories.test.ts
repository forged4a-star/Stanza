import { describe, expect, it } from 'vitest';
import { openTestDb } from '../test/nodeDb';
import * as s from './stories';
import { createWorld, OPEN_WORLD } from './worlds';

const titles = (nodes: s.StoryNode[]): unknown[] => nodes.map((n) => (n.children.length ? [n.title, titles(n.children)] : n.title));

describe('stories', () => {
  it('a new story lives in its world with an empty manuscript', async () => {
    const db = await openTestDb();
    const w = await createWorld(db, { name: 'Soap' });
    const st = await s.createStory(db, { world: w.id, title: ' The Long Wash ' });
    expect(st.title).toBe('The Long Wash');
    expect(await s.listStories(db, w.id)).toMatchObject([{ id: st.id, sections: 0, words: 0 }]);
    expect(await s.listStories(db, OPEN_WORLD)).toEqual([]);
    expect((await s.loadTree(db, st.id)).length).toBe(0);
  });

  it('folders nest, sections sit inside them, and order holds through moves', async () => {
    const db = await openTestDb();
    const st = await s.createStory(db, { world: OPEN_WORLD, title: 'A' });
    const part1 = await s.addNode(db, st.id, { kind: 'folder', title: 'Part one' });
    const ch1 = await s.addNode(db, st.id, { kind: 'section', title: 'Chapter 1', parentId: part1.id, role: 'chapter' });
    const ch2 = await s.addNode(db, st.id, { kind: 'section', title: 'Chapter 2', parentId: part1.id });
    const sub = await s.addNode(db, st.id, { kind: 'folder', title: 'Flashbacks', parentId: part1.id });
    await s.addNode(db, st.id, { kind: 'section', title: 'Notes' });
    expect(titles(await s.loadTree(db, st.id))).toEqual([['Part one', ['Chapter 1', 'Chapter 2', 'Flashbacks']], 'Notes']);
    await s.moveNode(db, ch2.id, -1);
    await s.moveInto(db, ch1.id, sub.id);
    expect(titles(await s.loadTree(db, st.id))).toEqual([['Part one', ['Chapter 2', ['Flashbacks', ['Chapter 1']]]], 'Notes']);
    await s.moveOut(db, ch1.id);
    expect(titles(await s.loadTree(db, st.id))).toEqual([['Part one', ['Chapter 2', 'Flashbacks', 'Chapter 1']], 'Notes']);
  });

  it('a folder cannot be moved into itself or its own folders', async () => {
    const db = await openTestDb();
    const st = await s.createStory(db, { world: OPEN_WORLD, title: 'A' });
    const a = await s.addNode(db, st.id, { kind: 'folder', title: 'A' });
    const b = await s.addNode(db, st.id, { kind: 'folder', title: 'B', parentId: a.id });
    expect(await s.moveInto(db, a.id, b.id)).toBe(false);
    expect(await s.moveInto(db, a.id, a.id)).toBe(false);
  });

  it('a section keeps prose and outline both, so switching never loses either', async () => {
    const db = await openTestDb();
    const st = await s.createStory(db, { world: OPEN_WORLD, title: 'A' });
    const sec = await s.addNode(db, st.id, { kind: 'section', title: 'Scene' });
    await s.updateNode(db, sec.id, { prose: 'One two three four.' });
    await s.updateNode(db, sec.id, { mode: 'outline', outline: [{ text: 'Soap arrives', depth: 0 }, { text: 'machine eats a sock', depth: 1 }] });
    const n = (await s.getNode(db, sec.id))!;
    expect(n.mode).toBe('outline');
    expect(n.prose).toBe('One two three four.');
    expect(n.outline).toEqual([{ text: 'Soap arrives', depth: 0 }, { text: 'machine eats a sock', depth: 1 }]);
    expect((await s.listStories(db, OPEN_WORLD))[0]).toMatchObject({ sections: 1, words: 4 });
  });

  it('deleting a folder takes its contents along, and undo brings them back', async () => {
    const db = await openTestDb();
    const st = await s.createStory(db, { world: OPEN_WORLD, title: 'A' });
    const f = await s.addNode(db, st.id, { kind: 'folder', title: 'F' });
    await s.addNode(db, st.id, { kind: 'section', title: 'In F', parentId: f.id });
    await s.deleteNode(db, f.id);
    expect(await s.loadTree(db, st.id)).toEqual([]);
    await s.restoreNode(db, f.id);
    expect(titles(await s.loadTree(db, st.id))).toEqual([['F', ['In F']]]);
  });

  it('versions of a section can be saved and restored', async () => {
    const db = await openTestDb();
    const st = await s.createStory(db, { world: OPEN_WORLD, title: 'A' });
    const sec = await s.addNode(db, st.id, { kind: 'section', title: 'Scene' });
    await s.updateNode(db, sec.id, { prose: 'first draft' });
    await s.saveVersion(db, sec.id, 'Before rewrite');
    await s.updateNode(db, sec.id, { prose: 'second draft' });
    const vs = await s.listVersions(db, sec.id);
    expect(vs.map((v) => [v.label, v.prose])).toEqual([['Before rewrite', 'first draft']]);
    await s.restoreVersion(db, vs[0].id);
    expect((await s.getNode(db, sec.id))!.prose).toBe('first draft');
    // restoring keeps what was there as a version too
    expect((await s.listVersions(db, sec.id)).map((v) => v.prose)).toEqual(['second draft', 'first draft']);
  });

  it('the plot map: acts from a template, beats with a kind and tension, in order', async () => {
    const db = await openTestDb();
    const st = await s.createStory(db, { world: OPEN_WORLD, title: 'A' });
    await s.applyTemplate(db, st.id, 'three-act');
    let map = await s.loadPlot(db, st.id);
    expect(map.map((a) => a.title)).toEqual(['Act I: Setup', 'Act II: Confrontation', 'Act III: Resolution']);
    expect(map[0].beats.map((b) => b.kind)).toEqual(['setup', 'inciting']);
    const twist = await s.addBeat(db, map[1].id, { title: 'The sock was a key', kind: 'twist', tension: 8 });
    await s.updateBeat(db, twist.id, { tension: 14 });
    map = await s.loadPlot(db, st.id);
    const got = map[1].beats.find((b) => b.id === twist.id)!;
    expect(got).toMatchObject({ kind: 'twist', tension: 10 });
    await s.moveBeat(db, twist.id, -1);
    // act II starts with three beats, so one step up puts the twist third
    expect((await s.loadPlot(db, st.id))[1].beats.map((b) => b.id).indexOf(twist.id)).toBe(2);
    await s.moveBeatToAct(db, twist.id, map[2].id);
    expect((await s.loadPlot(db, st.id))[2].beats.at(-1)!.id).toBe(twist.id);
  });

  it('links join beats to sections, songs and comic pages, both ways', async () => {
    const db = await openTestDb();
    const st = await s.createStory(db, { world: OPEN_WORLD, title: 'A' });
    await s.applyTemplate(db, st.id, 'blank');
    const act = (await s.loadPlot(db, st.id))[0];
    const beat = await s.addBeat(db, act.id, { title: 'Midpoint', kind: 'midpoint' });
    await s.link(db, OPEN_WORLD, { type: 'beat', id: beat.id }, { type: 'song', id: 'song1' });
    await s.link(db, OPEN_WORLD, { type: 'beat', id: beat.id }, { type: 'song', id: 'song1' });
    await s.link(db, OPEN_WORLD, { type: 'comic_page', id: 'p1' }, { type: 'beat', id: beat.id });
    expect((await s.linksOf(db, { type: 'beat', id: beat.id })).map((l) => `${l.type}:${l.id}`).sort()).toEqual(['comic_page:p1', 'song:song1']);
    expect((await s.linksOf(db, { type: 'song', id: 'song1' })).map((l) => `${l.type}:${l.id}`)).toEqual([`beat:${beat.id}`]);
    await s.unlink(db, { type: 'beat', id: beat.id }, { type: 'song', id: 'song1' });
    expect((await s.linksOf(db, { type: 'song', id: 'song1' }))).toEqual([]);
  });
});
