import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { createSerialDb, type SqlParam } from './driver';
import { MIGRATIONS, migrate } from './schema';
import { openTestDb } from '../test/nodeDb';
import * as repo from './repo';
import * as w from './worlds';

const DAY = 86_400_000;

describe('worlds', () => {
  it('migration keeps existing rows in Open World', async () => {
    const raw = new DatabaseSync(':memory:');
    const db = createSerialDb({
      exec: async (sql) => void raw.exec(sql),
      run: async (sql, params: SqlParam[] = []) => void raw.prepare(sql).run(...params),
      all: async <T,>(sql: string, params: SqlParam[] = []) => raw.prepare(sql).all(...params) as T[],
      first: async <T,>(sql: string, params: SqlParam[] = []) => (raw.prepare(sql).get(...params) as T) ?? null,
    });
    for (let v = 0; v < 6; v++) raw.exec(MIGRATIONS[v]);
    raw.exec('PRAGMA user_version = 6');
    raw.exec(`INSERT INTO songs (id, title, created_at, updated_at, opened_at) VALUES ('s1', 'Old', 1, 1, 1)`);
    raw.exec(`INSERT INTO ideas (id, kind, text, created_at) VALUES ('i1', 'text', 'old idea', 1)`);
    await migrate(db);
    expect((await db.first<{ world_id: string }>(`SELECT world_id FROM songs WHERE id='s1'`))!.world_id).toBe('open-world');
    expect((await db.first<{ world_id: string }>(`SELECT world_id FROM ideas WHERE id='i1'`))!.world_id).toBe('open-world');
    const worlds = await w.listWorlds(db);
    expect(worlds[0]).toMatchObject({ id: w.OPEN_WORLD, name: 'Open World', kind: 'open', songs: 1, ideas: 1 });
  });

  it('listWorlds puts Open World first with counts', async () => {
    const db = await openTestDb();
    const soap = await w.createWorld(db, { name: 'This is Soap', color: '#3a7' });
    await repo.createSong(db, { title: 'A', world: soap.id });
    await repo.createSong(db, { title: 'B', world: soap.id });
    await w.saveEntity(db, { worldId: soap.id, kind: 'character', name: 'Soap' });
    await w.saveEntity(db, { worldId: soap.id, kind: 'place', name: 'Laundromat' });
    const list = await w.listWorlds(db);
    expect(list.map((x) => x.id)).toEqual([w.OPEN_WORLD, soap.id]);
    expect(list[1]).toMatchObject({ name: 'This is Soap', color: '#3a7', songs: 2, characters: 1, places: 1, kind: 'world' });
  });

  it('createWorld / updateWorld / touchWorld order by opened', async () => {
    const db = await openTestDb();
    const a = await w.createWorld(db, { name: 'A' });
    const b = await w.createWorld(db, { name: 'B' });
    await w.touchWorld(db, a.id, Date.now() + 1000);
    expect((await w.listWorlds(db)).map((x) => x.name)).toEqual(['Open World', 'A', 'B']);
    await w.updateWorld(db, b.id, { name: '  B2 ', notes: 'n' });
    expect(await w.getWorld(db, b.id)).toMatchObject({ name: 'B2', notes: 'n' });
    await w.updateWorld(db, b.id, { name: '   ' });
    expect((await w.getWorld(db, b.id))!.name).toBe('B2');
    expect((await w.createWorld(db, { name: '' })).name).toBe('Untitled world');
  });

  it('deleteWorld moves contents to Open World', async () => {
    const db = await openTestDb();
    const x = await w.createWorld(db, { name: 'X' });
    const song = await repo.createSong(db, { world: x.id });
    await repo.addIdea(db, 'text', 'hello', null, x.id);
    await repo.createSetlist(db, 'Gig', x.id);
    const c = await w.createCollection(db, x.id, 'Keep');
    await w.saveEntity(db, { worldId: x.id, kind: 'character', name: 'Gone' });
    expect(await w.deleteWorld(db, x.id)).toBe(true);
    expect(await w.getWorld(db, x.id)).toBeNull();
    expect((await repo.listSongs(db, { world: w.OPEN_WORLD })).map((s) => s.id)).toContain(song.song.id);
    expect((await repo.listIdeas(db, false, w.OPEN_WORLD)).length).toBe(1);
    expect((await repo.listSetlists(db, w.OPEN_WORLD)).length).toBe(1);
    expect((await w.listCollections(db, w.OPEN_WORLD)).map((k) => k.id)).toEqual([c]);
    expect(await w.listEntities(db, x.id)).toEqual([]);
    expect(await w.deleteWorld(db, w.OPEN_WORLD)).toBe(false);
    expect(await w.getWorld(db, w.OPEN_WORLD)).not.toBeNull();
  });

  it('entities save, list by kind, reorder, delete', async () => {
    const db = await openTestDb();
    const x = await w.createWorld(db, { name: 'X' });
    const a = await w.saveEntity(db, { worldId: x.id, kind: 'character', name: 'Ann', role: 'lead' });
    const b = await w.saveEntity(db, { worldId: x.id, kind: 'character', name: 'Ben' });
    await w.saveEntity(db, { worldId: x.id, kind: 'place', name: 'Town' });
    expect((await w.listEntities(db, x.id, 'character')).map((e) => e.name)).toEqual(['Ann', 'Ben']);
    await w.reorderEntities(db, [b.id, a.id]);
    expect((await w.listEntities(db, x.id, 'character')).map((e) => e.name)).toEqual(['Ben', 'Ann']);
    await w.saveEntity(db, { ...a, description: 'tall' });
    expect((await w.listEntities(db, x.id, 'character')).find((e) => e.id === a.id)).toMatchObject({ role: 'lead', description: 'tall' });
    await w.deleteEntity(db, a.id);
    expect((await w.listEntities(db, x.id)).map((e) => e.name).sort()).toEqual(['Ben', 'Town']);
  });

  it('moveToWorld copies used characters once', async () => {
    const db = await openTestDb();
    const to = await w.createWorld(db, { name: 'Soap' });
    const song = await repo.createSong(db, { title: 'Loose' });
    const c = await w.saveEntity(db, { worldId: w.OPEN_WORLD, kind: 'character', name: 'Kid', role: 'narrator' });
    await w.saveEntity(db, { worldId: to.id, kind: 'place', name: 'Kid' });
    await w.moveToWorld(db, 'song', song.song.id, to.id, { entityIds: [c.id] });
    await w.moveToWorld(db, 'song', song.song.id, to.id, { entityIds: [c.id] });
    expect((await repo.listSongs(db, { world: to.id })).map((s) => s.title)).toEqual(['Loose']);
    const chars = await w.listEntities(db, to.id, 'character');
    expect(chars.map((e) => [e.name, e.role])).toEqual([['Kid', 'narrator']]);
    // the original stays where it was
    expect((await w.listEntities(db, w.OPEN_WORLD)).length).toBe(1);
    // moving to a world that does not exist does nothing
    await w.moveToWorld(db, 'song', song.song.id, 'nope');
    expect((await repo.listSongs(db, { world: to.id })).length).toBe(1);
  });

  it('collections hold mixed items and cascade on delete', async () => {
    const db = await openTestDb();
    const song = await repo.createSong(db, { title: 'S' });
    const idea = await repo.addIdea(db, 'text', 'i');
    const k = await w.createCollection(db, w.OPEN_WORLD, 'Rainy');
    await w.addToCollection(db, k, 'song', song.song.id);
    await w.addToCollection(db, k, 'idea', idea.id);
    await w.addToCollection(db, k, 'idea', idea.id);
    expect(await w.listCollections(db, w.OPEN_WORLD)).toEqual([{ id: k, name: 'Rainy', count: 2 }]);
    expect((await w.collectionItems(db, k)).map((i) => i.type).sort()).toEqual(['idea', 'song']);
    await w.removeFromCollection(db, k, 'idea', idea.id);
    await w.renameCollection(db, k, 'Rain');
    expect(await w.listCollections(db, w.OPEN_WORLD)).toEqual([{ id: k, name: 'Rain', count: 1 }]);
    await w.deleteCollection(db, k);
    expect(await db.all(`SELECT * FROM collection_items`)).toEqual([]);
  });

  it('staleItems returns songs and ideas older than 30 days', async () => {
    const db = await openTestDb();
    const now = Date.now();
    const old = await repo.createSong(db, { title: 'Old' });
    await db.run(`UPDATE songs SET updated_at = ?, opened_at = ? WHERE id = ?`, [now - 31 * DAY, now - 31 * DAY, old.song.id]);
    await repo.createSong(db, { title: 'Fresh' });
    const idea = await repo.addIdea(db, 'text', 'ancient');
    await db.run(`UPDATE ideas SET created_at = ? WHERE id = ?`, [now - 40 * DAY, idea.id]);
    const stale = await w.staleItems(db, w.OPEN_WORLD, now);
    expect(stale.map((s) => [s.type, s.title])).toEqual([['idea', 'ancient'], ['song', 'Old']]);
  });
});
