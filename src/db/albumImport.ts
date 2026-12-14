/**
 * Save a pasted album (see core/lyrics/album) as songs in a world. A track whose
 * title matches a song already in that world updates that song: its old
 * lyrics are kept as a "Before import" snapshot first, so the change can be
 * undone from Versions. Other tracks become new songs. Recordings are untouched.
 */
import type { AlbumSection, AlbumTrack } from '../core/lyrics/album';
import type { SongDoc } from '../core/model';
import type { Db } from './driver';
import * as repo from './repo';

export type AlbumAction = 'new' | 'update' | 'same';
export interface AlbumPlanRow {
  track: AlbumTrack;
  action: AlbumAction;
  /** the song it updates (or that already matches) */
  songId: string | null;
}

const key = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const linesOf = (s: AlbumSection) => (s.lines.length ? s.lines.map((l) => l.text) : ['']);

function sameAs(doc: SongDoc, t: AlbumTrack): boolean {
  const a = doc.sections.map((s) => [s.kind, s.label, s.lines.map((l) => l.text), s.feeling]);
  const b = t.sections.map((s) => [s.kind, s.label, linesOf(s), s.feeling]);
  return JSON.stringify(a) === JSON.stringify(b);
}

export async function planAlbum(db: Db, tracks: AlbumTrack[], world: string): Promise<AlbumPlanRow[]> {
  const songs = await repo.listSongs(db, { world });
  const byTitle = new Map<string, string>();
  for (const s of songs) if (s.title.trim() && !byTitle.has(key(s.title))) byTitle.set(key(s.title), s.id);
  const claimed = new Set<string>();
  const rows: AlbumPlanRow[] = [];
  for (const raw of tracks) {
    const track = { ...raw, title: raw.title.trim() || (raw.number !== null ? `Track ${raw.number}` : 'Untitled') };
    const id = byTitle.get(key(track.title));
    if (!id || claimed.has(id)) {
      rows.push({ track, action: 'new', songId: null });
      continue;
    }
    claimed.add(id);
    const doc = await repo.loadSong(db, id);
    rows.push({ track, action: doc && sameAs(doc, track) ? 'same' : 'update', songId: id });
  }
  return rows;
}

const toNew = (s: AlbumSection): repo.NewSection => ({
  kind: s.kind,
  label: s.label,
  feeling: s.feeling,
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
      await repo.createSnapshot(db, songId, 'Before import', false);
      await db.tx(async (d) => {
        await d.run(`DELETE FROM sections WHERE song_id = ?`, [songId]);
        for (let i = 0; i < sections.length; i++) await repo.insertSection(d, songId, i, sections[i]);
        await repo.touchSong(d, songId);
        await repo.refreshSearchText(d, songId);
      });
      updated++;
      firstSongId ??= songId;
    } else if (row.action === 'new') {
      const made = await repo.createSong(db, { title: row.track.title, world, sections: [{ kind: 'verse', lines: [''] }] });
      await db.tx(async (d) => {
        await d.run(`DELETE FROM sections WHERE song_id = ?`, [made.song.id]);
        for (let i = 0; i < sections.length; i++) await repo.insertSection(d, made.song.id, i, sections[i]);
        await repo.refreshSearchText(d, made.song.id);
      });
      added++;
      firstSongId ??= made.song.id;
    }
  }
  return { added, updated, firstSongId };
}
