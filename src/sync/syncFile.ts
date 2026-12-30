/**
 * The sync file: everything on this device in one .stanza-sync file (songs,
 * takes and their audio, ideas, the scrapyard, versions, setlists, videos,
 * cards, kits, band and coach data, writing history), to carry to another
 * phone, tablet or PC by Quick Share, Drive, USB or email, and merge there.
 *
 * Merging never throws work away:
 *  - songs: the newer copy wins; if that replaces yours, yours is kept first as
 *    a version ("Before sync file from <device>") in Versions
 *  - setlists, albums, videos, cards, kits, band settings, studio sessions: the newer copy wins
 *  - ideas, scraps, versions, history, coach runs, goals, folders, card styles:
 *    combined (nothing is overwritten, nothing is doubled)
 *  - learning progress and macros: combined, nothing goes backwards
 *  - takes: combined, audio copied when this device doesn't have it
 * Device settings (like a sync server key) are never in the file. The look
 * and screen layout ride along, and are only applied if the person says so.
 *
 * A file can also hold just some worlds, albums or songs, or only recordings
 * (see ./scope). Those only add or update what is in them.
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { Recording, SongDoc } from '../core/model';
import type { Db, SqlDriver, SqlParam } from '../db/driver';
import * as repo from '../db/repo';
import { OPEN_WORLD } from '../db/worlds';
import { cleanStudio, mergeStudio } from '../core/studio/progress';
import { extForMime } from '../core/export/projectZip';
import { artIn, EVERYTHING, namesIn, songsIn, tablesIn, takesIn, type ScopeKind, type SyncScope } from './scope';

export interface SyncBlobs {
  read(name: string): Promise<Uint8Array | null>;
  write(name: string, bytes: Uint8Array): Promise<void>;
  has(name: string): Promise<boolean>;
}

type Row = Record<string, unknown>;

export interface SyncSong {
  id: string;
  updatedAt: number;
  deletedAt: number | null;
  doc: SongDoc;
  /** the world it belongs to (files from before worlds have none) */
  worldId?: string;
}

export interface SyncBundle {
  format: 'stanza-sync';
  /** 2 = only part of Stanza, which older versions can't merge safely */
  version: 1 | 2;
  exportedAt: number;
  device: string;
  songs: SyncSong[];
  recordings: Recording[];
  tables: Record<string, Row[]>;
  /** look and screen layout (applied only when asked) */
  prefs: Record<string, unknown> | null;
  /** learning progress and macros (files from before Learn have none) */
  studio?: unknown;
  /** what was chosen, when it is not everything */
  scope?: { kind: ScopeKind; names: string[] };
  /** song titles, for takes that arrive without their song */
  takeSongs?: Record<string, string>;
  /** recording file name → path inside the zip */
  audio: Record<string, string>;
}

export interface MergeReport {
  songsAdded: number;
  songsUpdated: number;
  songsKept: number;
  snapshots: number;
  takesAdded: number;
  audioCopied: number;
  rowsAdded: number;
  rowsUpdated: number;
  /** rows that point at something missing on both devices (skipped, nothing else is affected) */
  rowsSkipped: number;
  prefs: Record<string, unknown> | null;
  device: string;
}

/** combined: rows are added if missing, never overwritten */
const UNION = ['ideas', 'scraps', 'snapshots', 'edit_log', 'card_styles', 'coach_runs', 'song_goals', 'story_versions'];
/** the newer row wins (by updated_at), keyed by its primary key */
const NEWER: Record<string, string> = { world_entities: 'id', comics: 'id', comic_pages: 'id', comic_panels: 'id', comic_lines: 'id', stories: 'id', studies: 'id', story_nodes: 'id', plot_acts: 'id', plot_beats: 'id', world_links: 'id', collections: 'id', setlists: 'id', albums: 'id', videos: 'id', song_cards: 'song_id', song_kits: 'song_id', song_bands: 'song_id', song_notes: 'song_id', song_studios: 'song_id', tape: 'line_id' };
/** primary keys of the other tables that are not called id */
const KEYS: Record<string, string> = { album_songs: 'song_id' };

const MANIFEST = 'stanza-sync.json';

export async function collectSync(db: Db, blobs: SyncBlobs | null, opts: { device: string; prefs: Record<string, unknown> | null; scope?: SyncScope }): Promise<{ bundle: SyncBundle; audio: Map<string, Uint8Array> }> {
  const scope = opts.scope ?? EVERYTHING;
  const all = scope.kind === 'all';
  const chosen = all ? null : new Set(await songsIn(db, scope));
  const songs: SyncSong[] = [];
  for (const c of await repo.songsChangedSince(db, -1)) {
    if (chosen && !chosen.has(c.id)) continue;
    const doc = await repo.loadSong(db, c.id);
    const w = await db.first<Row>(`SELECT world_id FROM songs WHERE id = ?`, [c.id]);
    if (doc) songs.push({ id: c.id, updatedAt: c.updatedAt, deletedAt: c.deletedAt, doc, worldId: (w?.world_id as string) ?? OPEN_WORLD });
  }
  const recordings = await takesIn(db, scope);
  let tables: Record<string, Row[]> = {};
  if (chosen) tables = await tablesIn(db, scope, [...chosen], recordings);
  else {
    for (const t of ['folders', 'worlds', 'edit_log', ...UNION, ...Object.keys(NEWER), 'setlist_items', 'album_songs', 'collection_items']) tables[t] = await db.all<Row>(`SELECT * FROM ${t}`);
    if (!scope.recordings) {
      // these are nothing without the audio
      tables.tape = [];
      tables.song_studios = [];
      tables.ideas = tables.ideas.filter((r) => r.recording_id == null);
    }
  }
  const audio = new Map<string, Uint8Array>();
  const paths: Record<string, string> = {};
  if (blobs) {
    let i = 0;
    for (const r of recordings) {
      if (paths[r.file]) continue;
      const bytes = await blobs.read(r.file);
      if (!bytes) continue;
      const p = `audio/${++i}.${extForMime(r.mime)}`;
      paths[r.file] = p;
      audio.set(p, bytes);
    }
    // art attached to comic pages and panels
    let k = 0;
    for (const name of await artIn(db, scope)) {
      if (paths[name]) continue;
      const bytes = await blobs.read(name);
      if (!bytes) continue;
      const p = `art/${++k}.${(name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png'}`;
      paths[name] = p;
      audio.set(p, bytes);
    }
  }
  const bundle: SyncBundle = { format: 'stanza-sync', version: all ? 1 : 2, exportedAt: Date.now(), device: opts.device, songs, recordings, tables, prefs: all ? opts.prefs : null, studio: all ? await repo.getSetting(db, 'studio', null) : null, audio: paths };
  if (!all) bundle.scope = { kind: scope.kind, names: await namesIn(db, scope) };
  if (scope.kind === 'recordings') {
    const titles = new Map((await db.all<Row>(`SELECT id, title FROM songs`)).map((r) => [String(r.id), String(r.title)]));
    bundle.takeSongs = Object.fromEntries(recordings.flatMap((r) => (r.songId ? [[r.songId, titles.get(r.songId)?.trim() || 'Untitled']] : [])));
  }
  return { bundle, audio };
}

export function packSync(bundle: SyncBundle, audio: Map<string, Uint8Array>): Uint8Array {
  const files: Zippable = { [MANIFEST]: strToU8(JSON.stringify(bundle)) };
  // audio is already compressed: store it as is
  for (const [p, bytes] of audio) files[p] = [bytes, { level: 0 }];
  return zipSync(files, { level: 6 });
}

export function unpackSync(zip: Uint8Array): { bundle: SyncBundle; audio: Map<string, Uint8Array> } {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(zip);
  } catch {
    throw new Error('This is not a Stanza sync file.');
  }
  const m = files[MANIFEST];
  if (!m) throw new Error(files['song.json'] ? 'This is a single-song project. Use Songs → More → Import instead.' : 'This is not a Stanza sync file.');
  let bundle: SyncBundle;
  try {
    bundle = JSON.parse(strFromU8(m)) as SyncBundle;
  } catch {
    throw new Error('This sync file is damaged.');
  }
  if (bundle?.format !== 'stanza-sync') throw new Error('This is not a Stanza sync file.');
  if (bundle.version > 2) throw new Error('This sync file is from a newer version of Stanza. Update the app on this device first.');
  const audio = new Map<string, Uint8Array>();
  for (const p of Object.values(bundle.audio ?? {})) if (files[p]) audio.set(p, files[p]);
  return { bundle, audio };
}

/** "Album: Night Drive, 9 songs and 14 takes" */
export function describeBundle(b: SyncBundle): string {
  const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
  const songs = count(b.songs.filter((x) => x.deletedAt === null).length, 'song');
  const takes = count(b.recordings.length, 'take');
  const kind = b.scope?.kind ?? 'all';
  const names = b.scope?.names ?? [];
  const list = names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ');
  if (kind === 'recordings') return `Just recordings${list ? ` (${list})` : ''}: ${takes}`;
  if (kind === 'all') return `${songs} and ${takes}`;
  const what = { worlds: 'World', albums: 'Album', songs: 'Song' }[kind] ?? 'Songs';
  return `${what}${names.length === 1 ? '' : 's'}: ${list}, ${songs} and ${takes}`;
}

async function columnsOf(d: SqlDriver, table: string): Promise<Set<string>> {
  return new Set((await d.all<{ name: string }>(`PRAGMA table_info(${table})`)).map((c) => c.name));
}

/**
 * Insert a row from the file using only the table's real columns. REPLACE changes the row in place:
 * INSERT OR REPLACE would delete it first, and take with it whatever belongs to it here (a world's characters).
 */
async function insertRow(d: SqlDriver, table: string, cols: Set<string>, row: Row, mode: 'NEW' | 'REPLACE', skip: string[] = []): Promise<boolean> {
  const keys = Object.keys(row).filter((k) => cols.has(k) && !skip.includes(k));
  if (!keys.length) return false;
  try {
    const pk = KEYS[table] ?? NEWER[table] ?? 'id';
    const change = keys.filter((k) => k !== pk).map((k) => `${k} = excluded.${k}`);
    const clash = mode === 'NEW' ? '' : ` ON CONFLICT(${pk}) DO ${change.length ? `UPDATE SET ${change.join(', ')}` : 'NOTHING'}`;
    await d.run(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})${clash}`, keys.map((k) => row[k] as SqlParam));
    return true;
  } catch {
    // e.g. a row about a song that was purged on the other device: skip just this row
    return false;
  }
}

const waitingId = (takeId: string) => `take-${takeId}`;

/**
 * Add a take. If its song isn't on this device, it waits in the Inbox under the song's name;
 * when the song is here at a later merge, a take still waiting goes to it. True if it was new.
 */
async function addTake(db: Db, rec: Recording, titles: Record<string, string> = {}): Promise<boolean> {
  const songHere = !rec.songId || !!(await db.first(`SELECT 1 AS x FROM songs WHERE id = ?`, [rec.songId]));
  return db.tx(async (d) => {
    if (!songHere) {
      const added = await repo.upsertRecording(d, { ...rec, songId: null, sectionId: null, lineId: null, title: `${titles[rec.songId!] ?? 'Song'}: ${rec.title}` });
      if (added) await d.run(`INSERT INTO ideas (id, kind, text, recording_id, created_at, world_id) VALUES (?, 'audio', '', ?, ?, ?)`, [waitingId(rec.id), rec.id, rec.createdAt, OPEN_WORLD]);
      return added;
    }
    if (await repo.upsertRecording(d, rec)) return true;
    if (rec.songId && (await d.first(`SELECT 1 AS x FROM ideas WHERE id = ? AND used_in_song_id IS NULL`, [waitingId(rec.id)]))) {
      await d.run(`UPDATE recordings SET song_id = ?, section_id = ?, line_id = ?, title = ? WHERE id = ?`, [rec.songId, rec.sectionId, rec.lineId, rec.title, rec.id]);
      await d.run(`DELETE FROM ideas WHERE id = ?`, [waitingId(rec.id)]);
    }
    return false;
  });
}

const n = (x: unknown) => (typeof x === 'number' ? x : Number(x ?? 0)) || 0;

export async function mergeSync(db: Db, bundle: SyncBundle, opts: { audio: Map<string, Uint8Array>; blobs: SyncBlobs | null }): Promise<MergeReport> {
  const r: MergeReport = { songsAdded: 0, songsUpdated: 0, songsKept: 0, snapshots: 0, takesAdded: 0, audioCopied: 0, rowsAdded: 0, rowsUpdated: 0, rowsSkipped: 0, prefs: bundle.prefs ?? null, device: bundle.device || 'another device' };

  const tables = bundle.tables ?? {};
  // ---- folders first: songs may sit in them
  await db.tx(async (d) => {
    const cols = await columnsOf(d, 'folders');
    for (const row of tables.folders ?? []) {
      if (!row || typeof row !== 'object' || row.id == null) continue;
      if (await d.first(`SELECT 1 AS x FROM folders WHERE id = ?`, [row.id as SqlParam])) continue;
      if (await insertRow(d, 'folders', cols, row, 'NEW')) r.rowsAdded++;
      else r.rowsSkipped++;
    }
    // worlds too: songs, ideas and characters belong to them. The newer copy wins.
    const wCols = await columnsOf(d, 'worlds');
    for (const row of tables.worlds ?? []) {
      if (!row || typeof row !== 'object' || row.id == null) continue;
      const local = await d.first<Row>(`SELECT updated_at FROM worlds WHERE id = ?`, [row.id as SqlParam]);
      if (local && n(local.updated_at) >= n(row.updated_at)) continue;
      // Open World stays Open World, whatever the file says
      const fixed = row.id === OPEN_WORLD ? { ...row, kind: 'open', name: 'Open World' } : row;
      if (await insertRow(d, 'worlds', wCols, fixed, 'REPLACE')) local ? r.rowsUpdated++ : r.rowsAdded++;
      else r.rowsSkipped++;
    }
  });
  const worldOfSong = async (id: string) => String((await db.first<Row>(`SELECT world_id FROM songs WHERE id = ?`, [id]))?.world_id ?? OPEN_WORLD);
  const setSongWorld = (id: string, world: string | undefined) => (world ? db.run(`UPDATE songs SET world_id = ? WHERE id = ?`, [world, id]) : Promise.resolve());

  // ---- songs: the newer copy wins; yours is kept as a version first
  for (const w of bundle.songs ?? []) {
    const local = await repo.loadSong(db, w.id);
    if (!local) {
      await repo.replaceSongDoc(db, w.doc, w.updatedAt, w.deletedAt);
      await setSongWorld(w.id, w.worldId);
      r.songsAdded++;
      continue;
    }
    const row = await db.first<Row>(`SELECT updated_at, deleted_at FROM songs WHERE id = ?`, [w.id]);
    const localAt = Math.max(n(row?.updated_at), n(row?.deleted_at));
    const differs = !repo.sameContent(local, w.doc);
    const trashChange = (local.song.deletedAt !== null) !== (w.deletedAt !== null);
    const worldChange = !!w.worldId && w.worldId !== (await worldOfSong(w.id));
    if (!differs && !trashChange && !worldChange) continue;
    if (w.updatedAt > localAt) {
      if (differs && (await repo.createSnapshot(db, w.id, `Before sync file from ${r.device}`))) r.snapshots++;
      await repo.replaceSongDoc(db, w.doc, w.updatedAt, w.deletedAt);
      await setSongWorld(w.id, w.worldId);
      r.songsUpdated++;
    } else r.songsKept++;
  }

  // ---- takes and their audio
  for (const rec of bundle.recordings ?? []) {
    if (await addTake(db, rec, bundle.takeSongs)) r.takesAdded++;
    const p = bundle.audio?.[rec.file];
    const bytes = p ? opts.audio.get(p) : undefined;
    if (bytes && opts.blobs && !(await opts.blobs.has(rec.file))) {
      await opts.blobs.write(rec.file, bytes);
      r.audioCopied++;
    }
  }

  // ---- other files (art on comic pages and panels): copied when this device doesn't have them
  const takeFiles = new Set((bundle.recordings ?? []).map((x) => x.file));
  for (const [name, p] of Object.entries(bundle.audio ?? {})) {
    if (takeFiles.has(name) || !/^[\w.-]+$/.test(name)) continue;
    const bytes = opts.audio.get(p);
    if (bytes && opts.blobs && !(await opts.blobs.has(name))) {
      await opts.blobs.write(name, bytes);
      r.audioCopied++;
    }
  }

  // ---- everything else
  await db.tx(async (d) => {
    // writing history has local numbers for ids: match entries by what they say instead
    const logCols = await columnsOf(d, 'edit_log');
    for (const row of tables.edit_log ?? []) {
      if (!row || typeof row !== 'object') continue;
      if (await d.first(`SELECT 1 AS x FROM edit_log WHERE song_id = ? AND at = ? AND kind = ?`, [row.song_id as SqlParam, row.at as SqlParam, row.kind as SqlParam])) continue;
      if (await insertRow(d, 'edit_log', logCols, row, 'NEW', ['id'])) r.rowsAdded++;
      else r.rowsSkipped++;
    }
    for (const t of UNION) {
      const rows = tables[t];
      if (!Array.isArray(rows) || !rows.length) continue;
      const cols = await columnsOf(d, t);
      const pk = t === 'song_goals' ? 'song_id' : 'id';
      for (const row of rows) {
        if (!row || typeof row !== 'object' || row[pk] == null) continue;
        if (await d.first(`SELECT 1 AS x FROM ${t} WHERE ${pk} = ?`, [row[pk] as SqlParam])) continue;
        if (await insertRow(d, t, cols, row, 'NEW')) r.rowsAdded++;
        else r.rowsSkipped++;
      }
    }
    const itemCols = await columnsOf(d, 'setlist_items');
    const albumCols = await columnsOf(d, 'album_songs');
    for (const [t, pk] of Object.entries(NEWER)) {
      const rows = tables[t];
      if (!Array.isArray(rows) || !rows.length) continue;
      const cols = await columnsOf(d, t);
      for (const row of rows) {
        if (!row || typeof row !== 'object' || row[pk] == null) continue;
        const local = await d.first<Row>(`SELECT updated_at FROM ${t} WHERE ${pk} = ?`, [row[pk] as SqlParam]);
        if (local && n(local.updated_at) >= n(row.updated_at)) continue;
        if (!(await insertRow(d, t, cols, row, 'REPLACE'))) {
          r.rowsSkipped++;
          continue;
        }
        if (local) r.rowsUpdated++;
        else r.rowsAdded++;
        if (t === 'setlists') {
          // a setlist that wins brings its songs, in its order
          await d.run(`DELETE FROM setlist_items WHERE setlist_id = ?`, [row.id as SqlParam]);
          for (const it of tables.setlist_items ?? []) if (it && it.setlist_id === row.id) await insertRow(d, 'setlist_items', itemCols, it, 'REPLACE');
        }
        if (t === 'albums') {
          // so does an album; a song listed in it leaves the album it was in here
          await d.run(`DELETE FROM album_songs WHERE album_id = ?`, [row.id as SqlParam]);
          for (const it of tables.album_songs ?? []) if (it && it.album_id === row.id) await insertRow(d, 'album_songs', albumCols, it, 'REPLACE');
        }
      }
    }
    // what is in each collection: added from either side, never removed by a file
    const ciCols = await columnsOf(d, 'collection_items');
    for (const row of tables.collection_items ?? []) {
      if (!row || typeof row !== 'object') continue;
      const key = [row.collection_id, row.item_type, row.item_id] as SqlParam[];
      if (await d.first(`SELECT 1 AS x FROM collection_items WHERE collection_id = ? AND item_type = ? AND item_id = ?`, key)) continue;
      if (await insertRow(d, 'collection_items', ciCols, row, 'NEW')) r.rowsAdded++;
      else r.rowsSkipped++;
    }
    // a take that was waiting for its song over there is already in its song here
    await d.run(`DELETE FROM ideas WHERE id = 'take-' || recording_id AND used_in_song_id IS NULL AND recording_id IN (SELECT id FROM recordings WHERE song_id IS NOT NULL)`);
    // anything in a world this device doesn't have goes to Open World, so it can't vanish
    for (const t of ['songs', 'ideas', 'setlists', 'albums', 'collections', 'comics', 'stories', 'world_links']) await d.run(`UPDATE ${t} SET world_id = ? WHERE world_id NOT IN (SELECT id FROM worlds)`, [OPEN_WORLD]);
  });
  if (bundle.studio) {
    const mine = cleanStudio(await repo.getSetting<unknown>(db, 'studio', null));
    const both = mergeStudio(mine, cleanStudio(bundle.studio));
    if (JSON.stringify(both) !== JSON.stringify(mine)) {
      await repo.setSetting(db, 'studio', both);
      r.rowsUpdated++;
    }
  }
  return r;
}

/** one line for the person, e.g. "2 new songs, 1 updated (your copy kept in Versions), 3 takes" */
export function describeMerge(r: MergeReport): string {
  const parts: string[] = [];
  if (r.songsAdded) parts.push(`${r.songsAdded} new ${r.songsAdded === 1 ? 'song' : 'songs'}`);
  if (r.songsUpdated) parts.push(`${r.songsUpdated} updated${r.snapshots ? ' (your copy is in Versions)' : ''}`);
  if (r.songsKept) parts.push(`${r.songsKept} kept as yours (newer here)`);
  if (r.takesAdded) parts.push(`${r.takesAdded} ${r.takesAdded === 1 ? 'take' : 'takes'}`);
  const other = r.rowsAdded + r.rowsUpdated;
  if (other) parts.push(`${other} other ${other === 1 ? 'item' : 'items'} (ideas, setlists, history…)`);
  return parts.length ? parts.join(', ') : 'Already up to date: nothing new in this file.';
}
