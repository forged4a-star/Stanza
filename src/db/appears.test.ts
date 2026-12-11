import { describe, expect, it } from 'vitest';
import { openTestDb } from '../test/nodeDb';
import * as c from './comics';
import * as repo from './repo';
import * as s from './stories';
import { appearsIn } from './appears';
import { createWorld, moveToWorld, saveEntity } from './worlds';

describe('appears in', () => {
  it('finds a character by name in sections and songs, and by the lines they speak in comics', async () => {
    const db = await openTestDb();
    const w = await createWorld(db, { name: 'Soap' });
    const soap = await saveEntity(db, { worldId: w.id, kind: 'character', name: 'Soap' });
    const st = await s.createStory(db, { world: w.id, title: 'Wash' });
    const sec = await s.addNode(db, st.id, { kind: 'section', title: 'Scene 1' });
    await s.updateNode(db, sec.id, { prose: 'Soap waits by the dryer.' });
    await s.addNode(db, st.id, { kind: 'section', title: 'Scene 2' });
    const comic = await c.createComic(db, { world: w.id, title: 'Issue 1' });
    const panel = (await c.loadComic(db, comic.id))!.pages[0].panels[0];
    const line = await c.addLine(db, panel.id, 'dialogue', soap.id);
    await c.updateLine(db, line.id, { text: 'Not again.' });
    const doc = await repo.createSong(db, { title: 'Spin Cycle' });
    await db.tx(async (d) => d.run(`UPDATE lines SET text = ? WHERE id = ?`, ['and soap goes round', doc.sections[0].lines[0].id]));
    await moveToWorld(db, 'song', doc.song.id, w.id);
    const hits = await appearsIn(db, w.id, soap);
    expect(hits.map((h) => `${h.label} | ${h.note}`)).toEqual(['Scene 1 | Wash', 'Issue 1, page 1 | Speaks 1 line', 'Spin Cycle | Song']);
    expect(hits[0].snippet).toBe('Soap waits by the dryer.');
  });
});
