import { describe, expect, it } from 'vitest';
import { openTestDb } from '../test/nodeDb';
import * as c from './comics';
import * as repo from './repo';
import * as s from './stories';
import { searchWorld } from './search';
import { createWorld, moveToWorld, saveEntity } from './worlds';

describe('search a world', () => {
  it('finds songs, sections, beats, comic panels and cast in one world only', async () => {
    const db = await openTestDb();
    const w = await createWorld(db, { name: 'Soap' });
    const other = await createWorld(db, { name: 'Other' });
    const doc = await repo.createSong(db, { title: 'Dryer Song' });
    await moveToWorld(db, 'song', doc.song.id, w.id);
    const st = await s.createStory(db, { world: w.id, title: 'Wash' });
    const sec = await s.addNode(db, st.id, { kind: 'section', title: 'Scene' });
    await s.updateNode(db, sec.id, { prose: 'The dryer stops.' });
    await s.applyTemplate(db, st.id, 'blank');
    await s.addBeat(db, (await s.loadPlot(db, st.id))[0].id, { title: 'Dryer breaks' });
    const comic = await c.createComic(db, { world: w.id, title: 'Issue 1' });
    await c.updatePanel(db, (await c.loadComic(db, comic.id))!.pages[0].panels[0].id, { description: 'A dryer, wide.' });
    await saveEntity(db, { worldId: w.id, kind: 'place', name: 'Dryer room' });
    const elsewhere = await s.createStory(db, { world: other.id, title: 'Dryer elsewhere' });
    void elsewhere;
    const hits = await searchWorld(db, w.id, 'dryer');
    expect(hits.map((h) => h.kind).sort()).toEqual(['beat', 'cast', 'panel', 'section', 'song']);
    expect(hits.find((h) => h.kind === 'section')!.snippet).toBe('The dryer stops.');
    expect(await searchWorld(db, w.id, ' ')).toEqual([]);
  });
});
