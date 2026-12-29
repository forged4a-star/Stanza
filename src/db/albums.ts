/** Albums: songs of one world in a set order. A song is in one album at most, and deleting an album never deletes a song. */
import { newId } from '../core/util/id';
import type { Db, SqlDriver } from './driver';
import { leaveAlbum } from './worlds';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export interface Album {
  id: string;
  name: string;
  folded: boolean;
  songIds: string[];
}

const touch = (d: SqlDriver, id: string) => d.run(`UPDATE albums SET updated_at = ? WHERE id = ?`, [Date.now(), id]);

/** A world's albums in order, each with its songs in order. Songs in the Trash are left out and come back when restored. */
export async function listAlbums(d: SqlDriver, world: string): Promise<Album[]> {
  const rows = await d.all<Row>(`SELECT id, name, folded FROM albums WHERE world_id = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [world]);
  const items = await d.all<Row>(
    `SELECT i.album_id, i.song_id FROM album_songs i JOIN songs s ON s.id = i.song_id JOIN albums a ON a.id = i.album_id
     WHERE a.world_id = ? AND s.world_id = a.world_id AND a.deleted_at IS NULL AND s.deleted_at IS NULL ORDER BY i.sort, i.rowid`,
    [world]
  );
  return rows.map((r) => ({ id: r.id, name: r.name, folded: !!r.folded, songIds: items.filter((x) => x.album_id === r.id).map((x) => String(x.song_id)) }));
}

/** A new album goes after the others. */
export async function createAlbum(d: SqlDriver, world: string, name: string): Promise<string> {
  const id = newId();
  const now = Date.now();
  const max = await d.first<Row>(`SELECT coalesce(max(sort), -1) AS m FROM albums WHERE world_id = ?`, [world]);
  await d.run(`INSERT INTO albums (id, world_id, name, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`, [id, world, name.trim() || 'Album', Number(max?.m ?? -1) + 1, now, now]);
  return id;
}

export async function renameAlbum(d: SqlDriver, id: string, name: string): Promise<void> {
  if (name.trim()) await d.run(`UPDATE albums SET name = ?, updated_at = ? WHERE id = ?`, [name.trim(), Date.now(), id]);
}

/** Folding is only how it looks here, so it does not count as a change. */
export async function foldAlbum(d: SqlDriver, id: string, folded: boolean): Promise<void> {
  await d.run(`UPDATE albums SET folded = ? WHERE id = ?`, [folded ? 1 : 0, id]);
}

/** Its songs go back to the loose ones; undoing brings the album back as it was. */
export async function deleteAlbum(d: SqlDriver, id: string, undo = false): Promise<void> {
  const now = Date.now();
  await d.run(`UPDATE albums SET deleted_at = ?, updated_at = ? WHERE id = ?`, [undo ? null : now, now, id]);
}

/** Puts a song at the end of an album, taking it out of the one it was in. null = in no album. */
export async function putInAlbum(db: Db, songId: string, albumId: string | null): Promise<void> {
  await db.tx(async (d) => {
    const was = await d.first<Row>(`SELECT album_id FROM album_songs WHERE song_id = ?`, [songId]);
    if (was && was.album_id === albumId) return;
    await leaveAlbum(d, songId);
    if (!albumId) return;
    const max = await d.first<Row>(`SELECT coalesce(max(sort), -1) AS m FROM album_songs WHERE album_id = ?`, [albumId]);
    await d.run(`INSERT INTO album_songs (song_id, album_id, sort) VALUES (?, ?, ?)`, [songId, albumId, Number(max?.m ?? -1) + 1]);
    await touch(d, albumId);
  });
}

export async function orderAlbum(db: Db, albumId: string, songIds: string[]): Promise<void> {
  await db.tx(async (d) => {
    for (let i = 0; i < songIds.length; i++) await d.run(`UPDATE album_songs SET sort = ? WHERE song_id = ? AND album_id = ?`, [i, songIds[i], albumId]);
    await touch(d, albumId);
  });
}

export async function orderAlbums(db: Db, ids: string[]): Promise<void> {
  await db.tx(async (d) => {
    for (let i = 0; i < ids.length; i++) await d.run(`UPDATE albums SET sort = ?, updated_at = ? WHERE id = ?`, [i, Date.now(), ids[i]]);
  });
}
