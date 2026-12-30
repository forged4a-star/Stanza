import { describe, expect, it } from 'vitest';
import * as repo from '../db/repo';
import * as worlds from '../db/worlds';
import * as comics from '../db/comics';
import { createAlbum, deleteAlbum, listAlbums, putInAlbum } from '../db/albums';
import { openTestDb } from '../test/nodeDb';
import { collectSync, describeBundle, mergeSync, packSync, unpackSync, type SyncBlobs } from './syncFile';
import { previewScope, type SyncScope } from './scope';

type TestDb = Awaited<ReturnType<typeof openTestDb>>;
const store = (init: string[] = []): SyncBlobs & { files: Map<string, Uint8Array> } => {
  const files = new Map(init.map((k) => [k, new Uint8Array([1, 2, 3])] as [string, Uint8Array]));
  return { files, read: async (n) => files.get(n) ?? null, write: async (n, b) => void files.set(n, b), has: async (n) => files.has(n) };
};
const count = (db: TestDb, table: string) => Number((db.raw.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n);

async function device() {
  const db = await openTestDb();
  const neon = (await worlds.createWorld(db, { name: 'Neon' })).id;
  const other = (await worlds.createWorld(db, { name: 'Other' })).id;
  const song = async (title: string, world: string) => {
    const id = (await repo.createSong(db, { title, world })).song.id;
    await repo.addRecording(db, { songId: id, title: 'Take 1', file: `${title}.m4a`, mime: 'audio/mp4', durationMs: 1000 });
    await repo.createSnapshot(db, id, `${title} v1`);
    return id;
  };
  const [one, two, three] = [await song('One', neon), await song('Two', neon), await song('Three', other)];
  const album = await createAlbum(db, neon, 'Night Drive');
  await putInAlbum(db, two, album);
  await putInAlbum(db, one, album);
  const hum = await repo.addRecording(db, { songId: null, title: 'Hum', file: 'hum.m4a', mime: 'audio/mp4', durationMs: 500 });
  await repo.addIdea(db, 'audio', '', hum.id, neon);
  await repo.addIdea(db, 'text', 'elsewhere', null, other);
  await repo.setSetting(db, 'studio', { done: { staff: 1 } });
  return { db, neon, other, one, two, three, album, hum, blobs: store(['One.m4a', 'Two.m4a', 'Three.m4a', 'hum.m4a']) };
}
const send = async (from: { db: TestDb; blobs: SyncBlobs }, scope: SyncScope, to: TestDb, toBlobs = store()) => {
  const made = await collectSync(from.db, from.blobs, { device: 'phone', prefs: { theme: 'dark' }, scope });
  const file = unpackSync(packSync(made.bundle, made.audio));
  return { file, blobs: toBlobs, report: await mergeSync(to, file.bundle, { audio: file.audio, blobs: toBlobs }) };
};
const titles = async (db: TestDb) => (await repo.listSongs(db)).map((s) => s.title).sort();

describe('choosing what goes in a sync file', () => {
  it('just one song: with its take and versions, and nothing else', async () => {
    const a = await device();
    const b = await openTestDb();
    const { file, blobs, report } = await send(a, { kind: 'songs', ids: [a.one], recordings: true }, b);
    expect(await titles(b)).toEqual(['One']);
    expect([...blobs.files.keys()]).toEqual(['One.m4a']);
    expect(count(b, 'snapshots')).toBe(1);
    expect(count(b, 'ideas') + count(b, 'albums')).toBe(0);
    expect(report.prefs).toBe(null);
    expect(file.bundle.studio ?? null).toBe(null);
    expect(file.bundle.version).toBe(2);
    expect(report.rowsSkipped).toBe(0);
    // it is in its world, by name
    expect((await worlds.listWorlds(b)).map((w) => w.name).sort()).toEqual(['Neon', 'Open World']);
    expect((await repo.listSongs(b, { world: a.neon })).length).toBe(1);
  });

  it('an album: its songs in its order', async () => {
    const a = await device();
    const b = await openTestDb();
    const { file } = await send(a, { kind: 'albums', ids: [a.album], recordings: true }, b);
    expect(await listAlbums(b, a.neon)).toMatchObject([{ name: 'Night Drive', songIds: [a.two, a.one] }]);
    expect(await titles(b)).toEqual(['One', 'Two']);
    expect(describeBundle(file.bundle)).toBe('Album: Night Drive, 2 songs and 2 takes');
  });

  it('a world: all that is in it, with its comics and their art, and no other world', async () => {
    const a = await device();
    await worlds.saveEntity(a.db, { worldId: a.neon, kind: 'character', name: 'Mara' });
    const comic = (await comics.createComic(a.db, { world: a.neon, title: 'Issue 1' })).id;
    await comics.addPage(a.db, comic);
    a.db.raw.prepare(`UPDATE comic_pages SET art = 'art.png' WHERE comic_id = ?`).run(comic);
    await a.blobs.write('art.png', new Uint8Array([9]));
    const b = await openTestDb();
    const { blobs, report } = await send(a, { kind: 'worlds', ids: [a.neon], recordings: true }, b);
    expect(await titles(b)).toEqual(['One', 'Two']);
    expect([...blobs.files.keys()].sort()).toEqual(['One.m4a', 'Two.m4a', 'art.png', 'hum.m4a']);
    expect((await repo.listIdeas(b, false, a.neon)).map((i) => i.recording?.title)).toEqual(['Hum']);
    expect([count(b, 'world_entities'), count(b, 'comics'), count(b, 'ideas'), report.rowsSkipped]).toEqual([1, 1, 1, 0]);
  });

  it('a song first, then its world: the world is filled in', async () => {
    const a = await device();
    a.db.raw.prepare(`UPDATE worlds SET notes = 'rain all year' WHERE id = ?`).run(a.neon);
    const b = await openTestDb();
    await send(a, { kind: 'songs', ids: [a.one], recordings: false }, b);
    expect((b.raw.prepare(`SELECT notes FROM worlds WHERE id = ?`).get(a.neon) as { notes: string }).notes).toBe('');
    await send(a, { kind: 'worlds', ids: [a.neon], recordings: false }, b);
    expect((b.raw.prepare(`SELECT notes FROM worlds WHERE id = ?`).get(a.neon) as { notes: string }).notes).toBe('rain all year');
  });

  it('a newer copy of a world never removes what is only on this device', async () => {
    const a = await device();
    const b = await openTestDb();
    await send(a, { kind: 'worlds', ids: [a.neon], recordings: false }, b);
    await worlds.saveEntity(b, { worldId: a.neon, kind: 'character', name: 'Only here' });
    a.db.raw.prepare(`UPDATE worlds SET name = 'Neon City', updated_at = updated_at + 1000 WHERE id = ?`).run(a.neon);
    await send(a, { kind: 'worlds', ids: [a.neon], recordings: false }, b);
    expect((await worlds.listWorlds(b)).find((w) => w.id === a.neon)?.name).toBe('Neon City');
    expect(count(b, 'world_entities')).toBe(1);
  });

  it('just recordings: a song that is here gets its take, others wait in the Inbox and find their song later', async () => {
    const a = await device();
    const b = await openTestDb();
    await send(a, { kind: 'songs', ids: [a.one], recordings: false }, b);
    expect(count(b, 'recordings')).toBe(0);
    const all: SyncScope = { kind: 'recordings', ids: null, recordings: true };
    const { file, blobs } = await send(a, all, b);
    expect(file.bundle.songs).toEqual([]);
    expect(Object.values(file.bundle.tables).flat().every((r) => !JSON.stringify(r).includes('v1'))).toBe(true);
    expect(blobs.files.size).toBe(4);
    expect((await repo.listRecordings(b, a.one)).map((r) => r.title)).toEqual(['Take 1']);
    const waiting = async () => (await repo.listIdeas(b)).map((i) => i.recording?.title).sort();
    expect(await waiting()).toEqual(['Hum', 'Three: Take 1', 'Two: Take 1']);
    // the same file again changes nothing
    await send(a, all, b, blobs);
    expect((await waiting()).length).toBe(3);
    await send(a, { kind: 'songs', ids: [a.two], recordings: true }, b, blobs);
    expect((await repo.listRecordings(b, a.two)).map((r) => r.title)).toEqual(['Take 1']);
    expect(await waiting()).toEqual(['Hum', 'Three: Take 1']);
  });

  it('a waiting take you put in a song yourself stays there', async () => {
    const a = await device();
    const b = await openTestDb();
    await send(a, { kind: 'recordings', ids: [a.two], recordings: true }, b);
    const mine = (await repo.createSong(b, { title: 'Mine' })).song.id;
    await repo.useIdea(b, (await repo.listIdeas(b))[0].id, mine, null);
    await send(a, { kind: 'songs', ids: [a.two], recordings: true }, b);
    expect((await repo.listRecordings(b, mine)).length).toBe(1);
    expect((await repo.listRecordings(b, a.two)).length).toBe(0);
  });

  it('a take waiting over there does not come back as a loose one', async () => {
    const a = await device();
    const b = await openTestDb();
    const { blobs } = await send(a, { kind: 'recordings', ids: [a.two], recordings: true }, b);
    await send({ db: b, blobs }, { kind: 'all', ids: null, recordings: true }, a.db, a.blobs as never);
    expect((await repo.listIdeas(a.db)).map((i) => i.recording?.title ?? i.text).sort()).toEqual(['Hum', 'elsewhere']);
    expect((await repo.listRecordings(a.db, a.two)).map((r) => r.title)).toEqual(['Take 1']);
  });

  it('recordings of chosen songs only', async () => {
    const a = await device();
    const b = await openTestDb();
    const { blobs } = await send(a, { kind: 'recordings', ids: [a.three], recordings: true }, b);
    expect([...blobs.files.keys()]).toEqual(['Three.m4a']);
  });

  it('everything without recordings: no audio, no takes, nothing skipped', async () => {
    const a = await device();
    const b = await openTestDb();
    const { file, blobs, report } = await send(a, { kind: 'all', ids: null, recordings: false }, b);
    expect(await titles(b)).toEqual(['One', 'Three', 'Two']);
    expect([blobs.files.size, count(b, 'recordings'), report.rowsSkipped]).toEqual([0, 0, 0]);
    expect(file.bundle.version).toBe(1);
    expect(report.prefs).toEqual({ theme: 'dark' });
  });

  it('what is in the Trash is not in a partial file, so nothing gets removed over there', async () => {
    const a = await device();
    const b = await openTestDb();
    const world: SyncScope = { kind: 'worlds', ids: [a.neon], recordings: false };
    await send(a, world, b);
    a.db.raw.prepare(`UPDATE songs SET deleted_at = ? WHERE id = ?`).run(Date.now() + 5000, a.one);
    await deleteAlbum(a.db, a.album);
    await send(a, world, b);
    expect(await titles(b)).toEqual(['One', 'Two']);
    expect((await listAlbums(b, a.neon)).length).toBe(1);
  });

  it('counts what a choice holds', async () => {
    const a = await device();
    expect(await previewScope(a.db, { kind: 'worlds', ids: [a.neon], recordings: true })).toMatchObject({ songs: 2, takes: 3 });
    expect(await previewScope(a.db, { kind: 'worlds', ids: [a.neon], recordings: false })).toMatchObject({ songs: 2, takes: 0, files: [] });
    expect(await previewScope(a.db, { kind: 'recordings', ids: null, recordings: true })).toMatchObject({ songs: 0, takes: 4 });
  });
});
