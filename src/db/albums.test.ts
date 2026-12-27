import { describe, expect, it } from 'vitest';
import { albumLyricsText, looseSongs, tracklistText, whenLabel } from '../core/song/album';
import { createAlbum, deleteAlbum, foldAlbum, listAlbums, orderAlbum, orderAlbums, putInAlbum, renameAlbum } from './albums';
import * as repo from './repo';
import { createWorld, deleteWorld, moveToWorld, OPEN_WORLD } from './worlds';
import { collectSync, mergeSync } from '../sync/syncFile';
import { openTestDb } from '../test/nodeDb';

const song = async (db: Awaited<ReturnType<typeof openTestDb>>, title: string, world = OPEN_WORLD) => {
  const id = (await repo.createSong(db, { world })).song.id;
  await repo.updateSong(db, id, { title });
  return id;
};
const see = async (db: Awaited<ReturnType<typeof openTestDb>>, world = OPEN_WORLD) => (await listAlbums(db, world)).map((a) => [a.name, a.songIds]);

describe('albums', () => {
  it('keep a set order, one album to a song', async () => {
    const db = await openTestDb();
    const [a, b, c] = [await song(db, 'A'), await song(db, 'B'), await song(db, 'C')];
    const one = await createAlbum(db, OPEN_WORLD, ' One ');
    const two = await createAlbum(db, OPEN_WORLD, 'Two');
    for (const x of [a, b, c]) await putInAlbum(db, x, one);
    await orderAlbum(db, one, [c, a, b]);
    expect(await see(db)).toEqual([['One', [c, a, b]], ['Two', []]]);
    await putInAlbum(db, a, two);
    await putInAlbum(db, b, null);
    await orderAlbums(db, [two, one]);
    await renameAlbum(db, one, 'First');
    await renameAlbum(db, two, '  ');
    await foldAlbum(db, two, true);
    expect(await see(db)).toEqual([['Two', [a]], ['First', [c]]]);
    expect((await listAlbums(db, OPEN_WORLD))[0].folded).toBe(true);
  });
  it('deleting one never deletes songs, and undo brings it back whole; trashed songs come back to their place', async () => {
    const db = await openTestDb();
    const [a, b] = [await song(db, 'A'), await song(db, 'B')];
    const one = await createAlbum(db, OPEN_WORLD, 'One');
    await putInAlbum(db, a, one);
    await putInAlbum(db, b, one);
    await deleteAlbum(db, one);
    expect([await see(db), (await repo.listSongs(db)).length]).toEqual([[], 2]);
    await deleteAlbum(db, one, true);
    expect(await see(db)).toEqual([['One', [a, b]]]);
    await repo.trashSong(db, a);
    expect(await see(db)).toEqual([['One', [b]]]);
    await repo.restoreSong(db, a);
    expect(await see(db)).toEqual([['One', [a, b]]]);
  });
  it('a song that moves to another world leaves its album; a deleted world hands its albums on', async () => {
    const db = await openTestDb();
    const w = (await createWorld(db, { name: 'W' })).id;
    const [a, b] = [await song(db, 'A', w), await song(db, 'B', w)];
    const one = await createAlbum(db, w, 'One');
    await putInAlbum(db, a, one);
    await putInAlbum(db, b, one);
    await moveToWorld(db, 'song', a, OPEN_WORLD);
    expect(await see(db, w)).toEqual([['One', [b]]]);
    await deleteWorld(db, w);
    expect(await see(db)).toEqual([['One', [b]]]);
  });
  it('travel in a sync file, and the newer order wins', async () => {
    const [x, y] = [await openTestDb(), await openTestDb()];
    const [a, b] = [await song(x, 'A'), await song(x, 'B')];
    const one = await createAlbum(x, OPEN_WORLD, 'One');
    await putInAlbum(x, a, one);
    await putInAlbum(x, b, one);
    const send = async () => mergeSync(y, (await collectSync(x, null, { device: 'x', prefs: null })).bundle, { audio: new Map(), blobs: null });
    await send();
    expect(await see(y)).toEqual([['One', [a, b]]]);
    await new Promise((r) => setTimeout(r, 5));
    await orderAlbum(x, one, [b, a]);
    await send();
    expect(await see(y)).toEqual([['One', [b, a]]]);
    await new Promise((r) => setTimeout(r, 5));
    await deleteAlbum(x, one);
    await send();
    expect([await see(y), (await repo.listSongs(y)).length]).toEqual([[], 2]);
  });
  it('as text', () => {
    expect(tracklistText('N', ['A', ' '])).toBe('N\n\n1. A\n2. Untitled\n');
    expect(albumLyricsText('N', [{ title: 'A', words: 'x\n' }, { title: '', words: '' }])).toBe('N\n\n---\n\n1. A\n\nx\n\n---\n\n2. Untitled\n\n(no words yet)\n');
    expect(looseSongs([{ id: 'a' }, { id: 'b' }], [{ songIds: ['a'] }])).toEqual([{ id: 'b' }]);
    const now = new Date(2026, 5, 10, 9).getTime();
    expect([whenLabel(now, now), whenLabel(new Date(2026, 5, 9, 23).getTime(), now)]).toEqual(['today', 'yesterday']);
  });
});
