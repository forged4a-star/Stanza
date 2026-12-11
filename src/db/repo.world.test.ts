import { describe, expect, it } from 'vitest';
import { openTestDb } from '../test/nodeDb';
import * as repo from './repo';
import { createWorld, OPEN_WORLD } from './worlds';

describe('world scoping', () => {
  it('scopes songs, ideas, setlists and tags to a world', async () => {
    const db = await openTestDb();
    const w = await createWorld(db, { name: 'W' });
    const a = await repo.createSong(db, { title: 'Open song' });
    const b = await repo.createSong(db, { title: 'World song', world: w.id });
    await repo.setSongTags(db, a.song.id, ['loose']);
    await repo.setSongTags(db, b.song.id, ['soap']);
    await repo.addIdea(db, 'text', 'open idea');
    await repo.addIdea(db, 'text', 'world idea', null, w.id);
    await repo.createSetlist(db, 'Open set');
    await repo.createSetlist(db, 'World set', w.id);

    expect((await repo.listSongs(db, { world: w.id })).map((s) => s.title)).toEqual(['World song']);
    expect((await repo.listSongs(db, { world: OPEN_WORLD })).map((s) => s.title)).toEqual(['Open song']);
    expect((await repo.listSongs(db)).length).toBe(2);
    expect((await repo.listSongs(db, { world: w.id }))[0].worldId).toBe(w.id);
    expect((await repo.listIdeas(db, false, w.id)).map((i) => i.text)).toEqual(['world idea']);
    expect((await repo.listIdeas(db)).length).toBe(2);
    expect((await repo.listSetlists(db, OPEN_WORLD)).map((s) => s.name)).toEqual(['Open set']);
    expect((await repo.listSetlists(db)).length).toBe(2);
    expect((await repo.allTags(db, w.id)).map((t) => t.tag)).toEqual(['soap']);
    expect(await repo.lastOpenedSongId(db, w.id)).toBe(b.song.id);
    expect(await repo.lastOpenedSongId(db, 'nowhere')).toBeNull();
  });
});
