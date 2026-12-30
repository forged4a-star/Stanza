/** Which part of Stanza goes in a sync file: all of it, some worlds, albums or songs, or only recordings. */
import type { Recording } from '../core/model';
import { parseBackground } from '../core/worlds/background';
import { artFiles } from '../db/comics';
import type { SqlDriver, SqlParam } from '../db/driver';
import * as repo from '../db/repo';
import { OPEN_WORLD } from '../db/worlds';

export type ScopeKind = 'all' | 'worlds' | 'albums' | 'songs' | 'recordings';

export interface SyncScope {
  kind: ScopeKind;
  /** the worlds, albums or songs chosen. For recordings: the songs they belong to, or null for every recording. */
  ids: string[] | null;
  /** audio and takes too (always so for 'recordings') */
  recordings: boolean;
}

export const EVERYTHING: SyncScope = { kind: 'all', ids: null, recordings: true };

type Row = Record<string, unknown>;

/** what is about one song, by song_id */
const SONG_TABLES = ['edit_log', 'scraps', 'snapshots', 'song_goals', 'coach_runs', 'videos', 'song_cards', 'song_kits', 'song_bands', 'song_notes'];
/** what is nothing without the audio */
const AUDIO_TABLES = ['song_studios', 'tape'];

/** rows whose column is one of these values, a few hundred at a time (SQLite limits how many a query can name) */
async function rowsIn(d: SqlDriver, table: string, col: string, values: string[], select = '*'): Promise<Row[]> {
  const out: Row[] = [];
  for (let i = 0; i < values.length; i += 400) {
    const some = values.slice(i, i + 400);
    out.push(...(await d.all<Row>(`SELECT ${select} FROM ${table} WHERE ${col} IN (${some.map(() => '?').join(',')})`, some as SqlParam[])));
  }
  return out;
}

const ids = (rows: Row[], col = 'id') => rows.map((r) => String(r[col]));
const live = (rows: Row[]) => rows.filter((r) => r.deleted_at == null);

/** Songs in the choice. Those in the Trash are left out of anything less than everything. */
export async function songsIn(d: SqlDriver, s: SyncScope): Promise<string[]> {
  if (s.kind === 'recordings') return [];
  if (s.kind === 'all') return ids(await d.all<Row>(`SELECT id FROM songs WHERE deleted_at IS NULL`));
  const picked = s.ids ?? [];
  if (s.kind === 'worlds') return ids(live(await rowsIn(d, 'songs', 'world_id', picked, 'id, deleted_at')));
  const wanted = s.kind === 'albums' ? ids(await rowsIn(d, 'album_songs', 'album_id', picked, 'song_id'), 'song_id') : picked;
  return ids(live(await rowsIn(d, 'songs', 'id', wanted, 'id, deleted_at')));
}

export async function takesIn(d: SqlDriver, s: SyncScope): Promise<Recording[]> {
  if (s.kind !== 'recordings' && !s.recordings) return [];
  const all = await repo.listAllRecordings(d);
  if (s.kind === 'all' || (s.kind === 'recordings' && !s.ids)) return all;
  const songs = new Set(s.kind === 'recordings' ? s.ids : await songsIn(d, s));
  const hums = new Set(s.kind === 'worlds' ? ids(await rowsIn(d, 'ideas', 'world_id', s.ids ?? [], 'recording_id'), 'recording_id') : []);
  return all.filter((r) => (r.songId && songs.has(r.songId)) || hums.has(r.id));
}

/** Pictures on comic pages and panels, and photos behind worlds. */
export async function artIn(d: SqlDriver, s: SyncScope): Promise<string[]> {
  if (s.kind === 'all') return artFiles(d);
  if (s.kind !== 'worlds') return [];
  const comics = ids(live(await rowsIn(d, 'comics', 'world_id', s.ids ?? [])));
  const pages = await rowsIn(d, 'comic_pages', 'comic_id', comics);
  const panels = await rowsIn(d, 'comic_panels', 'page_id', ids(pages));
  const photos = (await rowsIn(d, 'worlds', 'id', s.ids ?? [], 'background')).flatMap((r) => {
    const b = r.background ? parseBackground(String(r.background), '') : null;
    return b?.kind === 'photo' ? [b.photo] : [];
  });
  return [...new Set([...ids([...pages, ...panels].filter((r) => r.art), 'art'), ...photos])];
}

/** Everything else that goes with a partial choice, by table. */
export async function tablesIn(d: SqlDriver, s: SyncScope, songs: string[], takes: Recording[]): Promise<Record<string, Row[]>> {
  const t: Record<string, Row[]> = {};
  if (s.kind === 'recordings') {
    // hums from the Inbox go back into the Inbox
    t.ideas = (await rowsIn(d, 'ideas', 'recording_id', takes.filter((r) => !r.songId).map((r) => r.id))).filter((r) => r.used_in_song_id == null);
    return t;
  }
  for (const table of [...SONG_TABLES, ...(s.recordings ? AUDIO_TABLES : [])]) t[table] = await rowsIn(d, table, 'song_id', songs);
  const picked = s.ids ?? [];
  if (s.kind === 'worlds') {
    const [comics, stories, sets, collections] = await Promise.all(['comics', 'stories', 'setlists', 'collections'].map((x) => rowsIn(d, x, 'world_id', picked)));
    t.worlds = await rowsIn(d, 'worlds', 'id', picked);
    t.world_entities = await rowsIn(d, 'world_entities', 'world_id', picked);
    t.world_links = await rowsIn(d, 'world_links', 'world_id', picked);
    t.ideas = (await rowsIn(d, 'ideas', 'world_id', picked)).filter((r) => s.recordings || r.recording_id == null);
    t.comics = live(comics);
    t.comic_pages = await rowsIn(d, 'comic_pages', 'comic_id', ids(t.comics));
    t.comic_panels = await rowsIn(d, 'comic_panels', 'page_id', ids(t.comic_pages));
    t.comic_lines = await rowsIn(d, 'comic_lines', 'panel_id', ids(t.comic_panels));
    t.stories = live(stories);
    t.story_nodes = await rowsIn(d, 'story_nodes', 'story_id', ids(t.stories));
    t.story_versions = await rowsIn(d, 'story_versions', 'node_id', ids(t.story_nodes));
    t.plot_acts = await rowsIn(d, 'plot_acts', 'story_id', ids(t.stories));
    t.plot_beats = await rowsIn(d, 'plot_beats', 'act_id', ids(t.plot_acts));
    t.setlists = sets;
    t.setlist_items = await rowsIn(d, 'setlist_items', 'setlist_id', ids(sets));
    t.collections = collections;
    t.collection_items = await rowsIn(d, 'collection_items', 'collection_id', ids(collections));
    t.albums = live(await rowsIn(d, 'albums', 'world_id', picked));
  } else {
    t.albums = s.kind === 'albums' ? live(await rowsIn(d, 'albums', 'id', picked)) : [];
    // only the name of the world each song is in: enough to put it there, and never newer than the real thing
    const homes = [...new Set([...ids(await rowsIn(d, 'songs', 'id', songs, 'world_id'), 'world_id'), ...ids(t.albums, 'world_id')])].filter((w) => w !== OPEN_WORLD);
    t.worlds = (await rowsIn(d, 'worlds', 'id', homes)).map(({ id, name, color, kind, created_at }) => ({ id, name, color, kind, created_at, updated_at: 0 }));
  }
  t.album_songs = await rowsIn(d, 'album_songs', 'album_id', ids(t.albums));
  return t;
}

/** What the chosen things are called, for the person opening the file. */
export async function namesIn(d: SqlDriver, s: SyncScope): Promise<string[]> {
  if (s.kind === 'all' || !s.ids) return [];
  const [table, col] = s.kind === 'worlds' ? ['worlds', 'name'] : s.kind === 'albums' ? ['albums', 'name'] : ['songs', 'title'];
  const rows = await rowsIn(d, table, 'id', s.ids, `id, ${col} AS name`);
  return s.ids.flatMap((id) => rows.filter((r) => r.id === id).map((r) => String(r.name).trim() || 'Untitled'));
}

export interface ScopePreview {
  songs: number;
  takes: number;
  /** audio and pictures, to add up their size */
  files: string[];
}

export async function previewScope(d: SqlDriver, s: SyncScope): Promise<ScopePreview> {
  const [songs, takes, art] = [await songsIn(d, s), await takesIn(d, s), await artIn(d, s)];
  return { songs: songs.length, takes: takes.length, files: [...new Set([...takes.map((r) => r.file), ...art])] };
}
