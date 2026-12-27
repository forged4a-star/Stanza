/**
 * Save a pasted album (see core/lyrics/album) as songs in a world. A track whose
 * title matches a song already in that world updates that song: its old
 * lyrics are kept as a "Before import" snapshot first, so the change can be
 * undone from Versions. Other tracks become new songs. Recordings are untouched.
 */
import { lyricStateOf } from '../core/lyrics/replay';
import type { AlbumSection, AlbumTrack } from '../core/lyrics/album';
import type { SongDoc } from '../core/model';
import type { Db } from './driver';
import * as repo from './repo';
import { listWorlds } from './worlds';

export type AlbumAction = 'new' | 'update' | 'same' | 'skip';
export interface AlbumPlanRow {
  track: AlbumTrack;
  action: AlbumAction;
  /** the song it updates (or that already matches) */
  songId: string | null;
  /** that song's title as it is in the app */
  songTitle?: string;
  /** that song lives in another world */
  otherWorld?: boolean;
  worldName?: string;
}

/**
 * Titles compared loosely, so "Kitchen light!", "\u201cKitchen Light\u201d", "03. Kitchen Light",
 * "Kitchen Light (draft)" and "The Kitchen Light" all find the song "Kitchen Light".
 */
export function looseKey(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[(\[](?:draft|demo|wip|new|old|final|rough|v\s?\d+|version\s?\d+|take\s?\d+)[)\]]/g, ' ')
    .replace(/^\s*(?:track\s*)?\d+\s*[.:)\-\u2013\u2014]\s*/, '')
    .replace(/['\u2019`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^the\s+/, '');
}

function likeness(a: string, b: string): number {
  const x = new Set(looseKey(a).split(' ').filter(Boolean));
  const y = new Set(looseKey(b).split(' ').filter(Boolean));
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / (x.size + y.size - both);
}

export type UpdateChoice = repo.SongListItem & { worldName: string; here: boolean };

/** Songs a track could update: this world first, then the rest, each by how close the title is. */
export async function updateChoices(db: Db, title: string, world: string): Promise<UpdateChoice[]> {
  const [songs, worlds] = await Promise.all([repo.listSongs(db), listWorlds(db)]);
  const names = new Map(worlds.map((w) => [w.id, w.name]));
  return songs
    .map((s) => ({ ...s, worldName: names.get(s.worldId) ?? '', here: s.worldId === world, score: likeness(title, s.title) }))
    .sort((a, b) => Number(b.here) - Number(a.here) || b.score - a.score || a.title.localeCompare(b.title))
    .map(({ score: _s, ...rest }) => rest);
}
const linesOf = (s: AlbumSection) => (s.lines.length ? s.lines.map((l) => l.text) : ['']);

function sameAs(doc: SongDoc, t: AlbumTrack): boolean {
  const a = doc.sections.map((s) => [s.kind, s.label, s.lines.map((l) => l.text), s.feeling]);
  const b = t.sections.map((s) => [s.kind, s.label, linesOf(s), s.feeling]);
  return JSON.stringify(a) === JSON.stringify(b);
}

export async function planAlbum(db: Db, tracks: AlbumTrack[], world: string): Promise<AlbumPlanRow[]> {
  const [songs, worlds] = await Promise.all([repo.listSongs(db), listWorlds(db)]);
  const names = new Map(worlds.map((w) => [w.id, w.name]));
  // this world's songs win over a song with the same title in another world
  const ordered = [...songs.filter((s) => s.worldId === world), ...songs.filter((s) => s.worldId !== world)];
  const claimed = new Set<string>();
  const rows: AlbumPlanRow[] = [];
  for (const raw of tracks) {
    const track = { ...raw, title: raw.title.trim() || (raw.number !== null ? `Track ${raw.number}` : 'Untitled') };
    const k = looseKey(track.title);
    const hit = k ? ordered.find((s) => !claimed.has(s.id) && looseKey(s.title) === k) : undefined;
    if (!hit) {
      rows.push({ track, action: 'new', songId: null });
      continue;
    }
    claimed.add(hit.id);
    rows.push(await matchRow(db, track, hit, world, names));
  }
  return rows;
}

async function matchRow(db: Db, track: AlbumTrack, song: repo.SongListItem, world: string, names: Map<string, string>): Promise<AlbumPlanRow> {
  const doc = await repo.loadSong(db, song.id);
  return {
    track,
    action: doc && sameAs(doc, track) ? 'same' : 'update',
    songId: song.id,
    songTitle: song.title,
    otherWorld: song.worldId !== world,
    worldName: names.get(song.worldId) ?? '',
  };
}

/** Point a track at a song picked by hand (or back to a new song / skip). */
export async function chooseFor(db: Db, row: AlbumPlanRow, pick: { songId: string } | 'new' | 'skip', world: string): Promise<AlbumPlanRow> {
  const base = { track: row.track, songId: null, songTitle: undefined, otherWorld: undefined, worldName: undefined };
  if (pick === 'new') return { ...base, action: 'new' };
  if (pick === 'skip') return { ...base, action: 'skip' };
  const [songs, worlds] = await Promise.all([repo.listSongs(db), listWorlds(db)]);
  const song = songs.find((s) => s.id === pick.songId);
  if (!song) return { ...base, action: 'new' };
  return matchRow(db, row.track, song, world, new Map(worlds.map((w) => [w.id, w.name])));
}

const toNew = (s: AlbumSection): repo.NewSection => ({
  kind: s.kind,
  label: s.label,
  feeling: s.feeling,
  repeats: s.repeats,
  bars: s.bars.map((c) => ({ chords: [c] })),
  lines: s.lines.length ? s.lines.map((l) => ({ text: l.text, chords: l.chords })) : [{ text: '' }],
});

export async function applyAlbum(db: Db, plan: AlbumPlanRow[], world: string): Promise<{ added: number; updated: number; firstSongId: string | null }> {
  let added = 0;
  let updated = 0;
  let firstSongId: string | null = null;
  for (const row of plan) {
    const sections = row.track.sections.length ? row.track.sections.map(toNew) : [{ kind: 'verse' as const, lines: [{ text: '' }] }];
    if (row.action === 'update' && row.songId) {
      const songId = row.songId;
      const old = await repo.loadSong(db, songId);
      await repo.createSnapshot(db, songId, 'Before import', false);
      await db.tx(async (d) => {
        await d.run(`DELETE FROM sections WHERE song_id = ?`, [songId]);
        for (let i = 0; i < sections.length; i++) await repo.insertSection(d, songId, i, sections[i]);
        await repo.touchSong(d, songId);
        await repo.refreshSearchText(d, songId);
      });
      const doc = await repo.loadSong(db, songId);
      if (doc) await repo.recordArrival(db, songId, old && lyricStateOf(old), lyricStateOf(doc));
      updated++;
      firstSongId ??= songId;
    } else if (row.action === 'new') {
      const made = await repo.createSong(db, { title: row.track.title, world, sections: [{ kind: 'verse', lines: [''] }] });
      await db.tx(async (d) => {
        await d.run(`DELETE FROM sections WHERE song_id = ?`, [made.song.id]);
        for (let i = 0; i < sections.length; i++) await repo.insertSection(d, made.song.id, i, sections[i]);
        await repo.refreshSearchText(d, made.song.id);
      });
      const doc = await repo.loadSong(db, made.song.id);
      if (doc) await repo.recordArrival(db, made.song.id, null, lyricStateOf(doc));
      added++;
      firstSongId ??= made.song.id;
    }
  }
  return { added, updated, firstSongId };
}
