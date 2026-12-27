/**
 * Worlds: a project's songs, ideas and setlists, plus its characters and places.
 * Open World is built in and holds everything that belongs to no project.
 */
import { newId } from '../core/util/id';
import type { Db, SqlDriver } from './driver';

export const OPEN_WORLD = 'open-world';
const STALE_MS = 30 * 86_400_000;

type Row = Record<string, any>;

export interface World {
  id: string;
  name: string;
  color: string;
  notes: string;
  kind: 'open' | 'world';
  createdAt: number;
  updatedAt: number;
  openedAt: number;
}

export interface WorldSummary extends World {
  songs: number;
  ideas: number;
  setlists: number;
  characters: number;
  places: number;
  comics: number;
  stories: number;
}

export type EntityKind = 'character' | 'place';

export interface WorldEntity {
  id: string;
  worldId: string;
  kind: EntityKind;
  name: string;
  role: string;
  description: string;
  notes: string;
  color: string;
  sort: number;
  createdAt: number;
  updatedAt: number;
}

export type ItemType = 'song' | 'idea' | 'setlist';

const worldFromRow = (r: Row): World => ({
  id: r.id,
  name: r.name,
  color: r.color ?? '',
  notes: r.notes ?? '',
  kind: r.kind === 'open' ? 'open' : 'world',
  createdAt: Number(r.created_at),
  updatedAt: Number(r.updated_at),
  openedAt: Number(r.opened_at),
});

const entityFromRow = (r: Row): WorldEntity => ({
  id: r.id,
  worldId: r.world_id,
  kind: r.kind === 'place' ? 'place' : 'character',
  name: r.name,
  role: r.role ?? '',
  description: r.description ?? '',
  notes: r.notes ?? '',
  color: r.color ?? '',
  sort: Number(r.sort),
  createdAt: Number(r.created_at),
  updatedAt: Number(r.updated_at),
});

// ------------------------------------------------------------------ worlds

export async function listWorlds(d: SqlDriver): Promise<WorldSummary[]> {
  const rows = await d.all<Row>(
    `SELECT w.*,
       (SELECT COUNT(*) FROM songs s WHERE s.world_id = w.id AND s.deleted_at IS NULL) AS n_songs,
       (SELECT COUNT(*) FROM ideas i WHERE i.world_id = w.id AND i.used_in_song_id IS NULL) AS n_ideas,
       (SELECT COUNT(*) FROM setlists l WHERE l.world_id = w.id) AS n_sets,
       (SELECT COUNT(*) FROM world_entities e WHERE e.world_id = w.id AND e.kind = 'character') AS n_chars,
       (SELECT COUNT(*) FROM world_entities e WHERE e.world_id = w.id AND e.kind = 'place') AS n_places,
       (SELECT COUNT(*) FROM comics c WHERE c.world_id = w.id AND c.deleted_at IS NULL) AS n_comics,
       (SELECT COUNT(*) FROM stories st WHERE st.world_id = w.id AND st.deleted_at IS NULL) AS n_stories
     FROM worlds w ORDER BY (w.kind = 'open') DESC, w.opened_at DESC, w.created_at DESC, w.rowid DESC`
  );
  return rows.map((r) => ({
    ...worldFromRow(r),
    songs: Number(r.n_songs),
    ideas: Number(r.n_ideas),
    setlists: Number(r.n_sets),
    characters: Number(r.n_chars),
    places: Number(r.n_places),
    comics: Number(r.n_comics),
    stories: Number(r.n_stories),
  }));
}

export async function getWorld(d: SqlDriver, id: string): Promise<World | null> {
  const r = await d.first<Row>(`SELECT * FROM worlds WHERE id = ?`, [id]);
  return r ? worldFromRow(r) : null;
}

export async function createWorld(d: SqlDriver, opts: { name: string; color?: string; notes?: string }): Promise<World> {
  const now = Date.now();
  const world: World = { id: newId(), name: opts.name.trim() || 'Untitled world', color: opts.color ?? '', notes: opts.notes ?? '', kind: 'world', createdAt: now, updatedAt: now, openedAt: now };
  await d.run(`INSERT INTO worlds (id, name, color, notes, kind, created_at, updated_at, opened_at) VALUES (?, ?, ?, ?, 'world', ?, ?, ?)`, [world.id, world.name, world.color, world.notes, now, now, now]);
  return world;
}

export async function updateWorld(d: SqlDriver, id: string, patch: Partial<Pick<World, 'name' | 'color' | 'notes'>>): Promise<void> {
  const cur = await getWorld(d, id);
  if (!cur) return;
  const name = patch.name !== undefined && patch.name.trim() ? patch.name.trim() : cur.name;
  await d.run(`UPDATE worlds SET name = ?, color = ?, notes = ?, updated_at = ? WHERE id = ?`, [name, patch.color ?? cur.color, patch.notes ?? cur.notes, Date.now(), id]);
}

export async function worldBackgrounds(d: SqlDriver): Promise<{ id: string; background: string }[]> {
  return (await d.all<Row>(`SELECT id, background FROM worlds`)).map((r) => ({ id: r.id, background: r.background ?? '' }));
}

export async function setWorldBackground(d: SqlDriver, id: string, background: string): Promise<void> {
  await d.run(`UPDATE worlds SET background = ?, updated_at = ? WHERE id = ?`, [background, Date.now(), id]);
}

export async function touchWorld(d: SqlDriver, id: string, at = Date.now()): Promise<void> {
  await d.run(`UPDATE worlds SET opened_at = ? WHERE id = ?`, [at, id]);
}

/** Deletes a world. Its songs, ideas, setlists and collections move to Open World; its characters and places go. */
export async function deleteWorld(db: Db, id: string): Promise<boolean> {
  if (id === OPEN_WORLD || !(await getWorld(db, id))) return false;
  await db.tx(async (d) => {
    for (const t of ['songs', 'ideas', 'setlists', 'albums', 'collections', 'comics', 'stories', 'world_links']) await d.run(`UPDATE ${t} SET world_id = ? WHERE world_id = ?`, [OPEN_WORLD, id]);
    await d.run(`DELETE FROM world_entities WHERE world_id = ?`, [id]);
    await d.run(`DELETE FROM worlds WHERE id = ?`, [id]);
  });
  return true;
}

// ------------------------------------------------------------------ characters and places

export async function listEntities(d: SqlDriver, worldId: string, kind?: EntityKind): Promise<WorldEntity[]> {
  const rows = await d.all<Row>(
    `SELECT * FROM world_entities WHERE world_id = ? ${kind ? 'AND kind = ?' : ''} ORDER BY sort, created_at, rowid`,
    kind ? [worldId, kind] : [worldId]
  );
  return rows.map(entityFromRow);
}

/** Inserts when there is no id (or the id is unknown), otherwise updates. */
export async function saveEntity(d: SqlDriver, e: Partial<WorldEntity> & { worldId: string; kind: EntityKind; name: string }): Promise<WorldEntity> {
  const now = Date.now();
  const existing = e.id ? await d.first<Row>(`SELECT * FROM world_entities WHERE id = ?`, [e.id]) : null;
  if (existing) {
    const cur = entityFromRow(existing);
    const next: WorldEntity = { ...cur, ...e, name: e.name.trim() || cur.name, updatedAt: now };
    await d.run(`UPDATE world_entities SET kind = ?, name = ?, role = ?, description = ?, notes = ?, color = ?, updated_at = ? WHERE id = ?`, [next.kind, next.name, next.role, next.description, next.notes, next.color, now, next.id]);
    return next;
  }
  const max = await d.first<Row>(`SELECT MAX(sort) AS m FROM world_entities WHERE world_id = ? AND kind = ?`, [e.worldId, e.kind]);
  const ent: WorldEntity = {
    id: e.id ?? newId(),
    worldId: e.worldId,
    kind: e.kind,
    name: e.name.trim() || (e.kind === 'place' ? 'Unnamed place' : 'Unnamed character'),
    role: e.role ?? '',
    description: e.description ?? '',
    notes: e.notes ?? '',
    color: e.color ?? '',
    sort: max?.m == null ? 0 : Number(max.m) + 1,
    createdAt: now,
    updatedAt: now,
  };
  await d.run(
    `INSERT INTO world_entities (id, world_id, kind, name, role, description, notes, color, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [ent.id, ent.worldId, ent.kind, ent.name, ent.role, ent.description, ent.notes, ent.color, ent.sort, now, now]
  );
  return ent;
}

export async function deleteEntity(d: SqlDriver, id: string): Promise<void> {
  await d.run(`DELETE FROM world_entities WHERE id = ?`, [id]);
}

export async function reorderEntities(d: SqlDriver, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i++) await d.run(`UPDATE world_entities SET sort = ? WHERE id = ?`, [i, ids[i]]);
}

/** Takes a song out of the album it is in, if any. */
export async function leaveAlbum(d: SqlDriver, songId: string): Promise<void> {
  const was = await d.first<Row>(`SELECT album_id FROM album_songs WHERE song_id = ?`, [songId]);
  if (!was) return;
  await d.run(`DELETE FROM album_songs WHERE song_id = ?`, [songId]);
  await d.run(`UPDATE albums SET updated_at = ? WHERE id = ?`, [Date.now(), was.album_id]);
}

// ------------------------------------------------------------------ moving between worlds

const TABLE: Record<ItemType, string> = { song: 'songs', idea: 'ideas', setlist: 'setlists' };

/** Moves an item to another world. Characters and places named in entityIds come along as copies, unless the target already has one of that kind and name. */
export async function moveToWorld(db: Db, type: ItemType, id: string, worldId: string, opts: { entityIds?: string[] } = {}): Promise<boolean> {
  if (!(await getWorld(db, worldId))) return false;
  await db.tx(async (d) => {
    await d.run(`UPDATE ${TABLE[type]} SET world_id = ? WHERE id = ?`, [worldId, id]);
    if (type === 'song') await leaveAlbum(d, id);
    // a move counts as a change, so a sync file carries it to your other devices
    if (type !== 'idea') await d.run(`UPDATE ${TABLE[type]} SET updated_at = ? WHERE id = ?`, [Date.now(), id]);
    for (const eid of opts.entityIds ?? []) {
      const r = await d.first<Row>(`SELECT * FROM world_entities WHERE id = ?`, [eid]);
      if (!r || r.world_id === worldId) continue;
      const src = entityFromRow(r);
      const clash = await d.first<Row>(`SELECT id FROM world_entities WHERE world_id = ? AND kind = ? AND lower(name) = lower(?)`, [worldId, src.kind, src.name]);
      if (clash) continue;
      await saveEntity(d, { worldId, kind: src.kind, name: src.name, role: src.role, description: src.description, notes: src.notes, color: src.color });
    }
  });
  return true;
}

/** Which world an item is in (null when it doesn't exist). */
export async function worldOf(d: SqlDriver, type: ItemType, id: string): Promise<string | null> {
  const r = await d.first<Row>(`SELECT world_id FROM ${TABLE[type]} WHERE id = ?`, [id]);
  return r ? String(r.world_id) : null;
}

// ------------------------------------------------------------------ collections

export async function listCollections(d: SqlDriver, worldId: string): Promise<{ id: string; name: string; count: number }[]> {
  const rows = await d.all<Row>(
    `SELECT c.id, c.name, (SELECT COUNT(*) FROM collection_items i WHERE i.collection_id = c.id) AS n FROM collections c WHERE c.world_id = ? ORDER BY c.name COLLATE NOCASE`,
    [worldId]
  );
  return rows.map((r) => ({ id: r.id, name: r.name, count: Number(r.n) }));
}

export async function createCollection(d: SqlDriver, worldId: string, name: string): Promise<string> {
  const id = newId();
  const now = Date.now();
  await d.run(`INSERT INTO collections (id, world_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`, [id, worldId, name.trim() || 'Collection', now, now]);
  return id;
}

export async function renameCollection(d: SqlDriver, id: string, name: string): Promise<void> {
  if (!name.trim()) return;
  await d.run(`UPDATE collections SET name = ?, updated_at = ? WHERE id = ?`, [name.trim(), Date.now(), id]);
}

export async function deleteCollection(d: SqlDriver, id: string): Promise<void> {
  await d.run(`DELETE FROM collection_items WHERE collection_id = ?`, [id]);
  await d.run(`DELETE FROM collections WHERE id = ?`, [id]);
}

export async function addToCollection(d: SqlDriver, collectionId: string, type: ItemType, itemId: string): Promise<void> {
  await d.run(`INSERT OR IGNORE INTO collection_items (collection_id, item_type, item_id, added_at) VALUES (?, ?, ?, ?)`, [collectionId, type, itemId, Date.now()]);
  await d.run(`UPDATE collections SET updated_at = ? WHERE id = ?`, [Date.now(), collectionId]);
}

export async function removeFromCollection(d: SqlDriver, collectionId: string, type: ItemType, itemId: string): Promise<void> {
  await d.run(`DELETE FROM collection_items WHERE collection_id = ? AND item_type = ? AND item_id = ?`, [collectionId, type, itemId]);
  await d.run(`UPDATE collections SET updated_at = ? WHERE id = ?`, [Date.now(), collectionId]);
}

export async function collectionItems(d: SqlDriver, collectionId: string): Promise<{ type: ItemType; id: string }[]> {
  const rows = await d.all<Row>(`SELECT item_type, item_id FROM collection_items WHERE collection_id = ? ORDER BY added_at DESC`, [collectionId]);
  return rows.map((r) => ({ type: r.item_type as ItemType, id: r.item_id }));
}

// ------------------------------------------------------------------ stale drafts

/** Songs and unused ideas nobody has touched for 30 days, oldest first. */
export async function staleItems(d: SqlDriver, worldId: string, now = Date.now()): Promise<{ type: ItemType; id: string; title: string; at: number }[]> {
  const cutoff = now - STALE_MS;
  const songs = await d.all<Row>(
    `SELECT id, title, MAX(updated_at, opened_at) AS at FROM songs WHERE world_id = ? AND deleted_at IS NULL AND MAX(updated_at, opened_at) < ?`,
    [worldId, cutoff]
  );
  const ideas = await d.all<Row>(`SELECT id, text, created_at AS at FROM ideas WHERE world_id = ? AND used_in_song_id IS NULL AND created_at < ?`, [worldId, cutoff]);
  return [
    ...songs.map((r) => ({ type: 'song' as const, id: r.id, title: r.title || 'Untitled', at: Number(r.at) })),
    ...ideas.map((r) => ({ type: 'idea' as const, id: r.id, title: r.text || 'A recorded idea', at: Number(r.at) })),
  ].sort((a, b) => a.at - b.at);
}
