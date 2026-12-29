/** What can be done with a song or an album from its ⋯, shared by a world's page and the writing page. */
import { router } from 'expo-router';
import { albumLyricsText, tracklistText } from '../../core/song/album';
import { moveItem } from '../../core/song/setlist';
import { createAlbum, deleteAlbum, listAlbums, orderAlbum, orderAlbums, putInAlbum, renameAlbum, type Album } from '../../db/albums';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { worldOf } from '../../db/worlds';
import { flushSaves } from '../../store/song';
import { askText, choose, toast } from '../../ui/Dialogs';
import { copyWithToast, exportText } from '../export/exportActions';

const named = (title: string) => title.trim() || 'Untitled';

export async function copySongLyrics(songId: string): Promise<void> {
  await flushSaves();
  const doc = await repo.loadSong(await getDb(), songId);
  if (doc) await copyWithToast(await exportText(doc, 'txt'), 'Lyrics copied');
}

export async function copyAlbumLyrics(album: Album): Promise<void> {
  await flushSaves();
  const db = await getDb();
  const songs: { title: string; words: string }[] = [];
  for (const id of album.songIds) {
    const doc = await repo.loadSong(db, id);
    if (doc) songs.push({ title: doc.song.title, words: await exportText(doc, 'lyrics') });
  }
  await copyWithToast(albumLyricsText(album.name, songs), 'Album lyrics copied');
}

export const copyTracklist = (album: Album, titles: string[]) => copyWithToast(tracklistText(album.name, titles), 'Tracklist copied');

/** Asks for a name and makes the album. Returns its id, or null when they changed their mind. */
export async function newAlbum(world: string): Promise<string | null> {
  const name = await askText('New album', '', { placeholder: 'Its name', ok: 'Create' });
  return name?.trim() ? createAlbum(await getDb(), world, name) : null;
}

/** Pick an album for a song, start one for it, or take it out. */
export async function pickAlbumFor(songId: string, title: string): Promise<void> {
  const db = await getDb();
  const world = await worldOf(db, 'song', songId);
  if (!world) return;
  const albums = await listAlbums(db, world);
  const now = albums.find((a) => a.songIds.includes(songId));
  const pick = await choose(
    named(title),
    [
      ...albums.filter((a) => a !== now).map((a) => ({ label: a.name, value: a.id })),
      { label: 'New album…', value: 'new' },
      ...(now ? [{ label: `Take out of ${now.name}`, value: 'out' }] : []),
    ],
    now ? `It’s in ${now.name}. Move it to:` : 'Put it in:'
  );
  if (!pick) return;
  if (pick === 'out') return takeOut(songId, now!);
  const to = pick === 'new' ? await newAlbum(world) : pick;
  if (!to) return;
  await putInAlbum(db, songId, to);
  toast(`Now in ${(await listAlbums(db, world)).find((a) => a.id === to)?.name ?? 'the album'}`);
}

async function takeOut(songId: string, from: Album): Promise<void> {
  await putInAlbum(await getDb(), songId, null);
  toast(`Taken out of ${from.name}. The song is still here.`);
}

/** The ⋯ beside a song. `onWorld` opens the sheet for moving it to another world; `reload` runs after a change, and after an undo. */
export async function songMenu(s: repo.SongListItem, album: Album | null, onWorld: () => void, reload: () => void): Promise<void> {
  const db = await getDb();
  const first = await choose(named(s.title), [
    { label: album ? 'Move to another album' : 'Put in an album', value: 'album' },
    ...(album ? [{ label: `Take out of ${album.name}`, value: 'out' }] : []),
    { label: 'Rename', value: 'rename' },
    ...(album ? [] : [{ label: s.pinned ? 'Unpin' : 'Pin to top', value: 'pin' }]),
    { label: 'More…', value: 'more' },
  ]);
  if (first === 'album') await pickAlbumFor(s.id, s.title);
  if (first === 'out' && album) await takeOut(s.id, album);
  if (first === 'rename') {
    const name = await askText('Rename song', s.title, { placeholder: 'Untitled' });
    if (name !== null) await repo.updateSong(db, s.id, { title: name.trim() });
  }
  if (first === 'pin') await repo.updateSong(db, s.id, { pinned: !s.pinned });
  if (first === 'more') {
    const at = album ? album.songIds.indexOf(s.id) : -1;
    const more = await choose(named(s.title), [
      ...(at > 0 ? [{ label: 'Move up', value: 'up' }] : []),
      ...(album && at < album.songIds.length - 1 ? [{ label: 'Move down', value: 'down' }] : []),
      { label: 'Duplicate', value: 'dup' },
      { label: 'Move to another world', value: 'world' },
      { label: 'Move to Trash', value: 'trash', danger: true },
    ]);
    if (more === 'up' || more === 'down') await orderAlbum(db, album!.id, moveItem(album!.songIds, at, at + (more === 'up' ? -1 : 1)));
    if (more === 'dup') await repo.duplicateSong(db, s.id);
    if (more === 'world') onWorld();
    if (more === 'trash') {
      await repo.trashSong(db, s.id);
      toast('Moved to Trash', { label: 'Undo', run: () => void repo.restoreSong(db, s.id).then(reload) });
    }
  }
  reload();
}

/** The ⋯ under an album. */
export async function albumMenu(a: Album, albums: Album[], onAdd: () => void, reload: () => void): Promise<void> {
  const db = await getDb();
  const at = albums.findIndex((x) => x.id === a.id);
  const pick = await choose(a.name, [
    { label: 'Add or remove songs', value: 'add' },
    { label: 'Rename', value: 'rename' },
    ...(at > 0 ? [{ label: 'Move album up', value: 'up' }] : []),
    ...(at < albums.length - 1 ? [{ label: 'Move album down', value: 'down' }] : []),
    { label: 'Delete album (songs stay)', value: 'delete', danger: true },
  ]);
  if (pick === 'add') return onAdd();
  if (pick === 'rename') {
    const name = await askText('Album name', a.name);
    if (name !== null) await renameAlbum(db, a.id, name);
  }
  if (pick === 'up' || pick === 'down') await orderAlbums(db, moveItem(albums, at, at + (pick === 'up' ? -1 : 1)).map((x) => x.id));
  if (pick === 'delete') {
    await deleteAlbum(db, a.id);
    toast('Album deleted. Its songs are still here.', { label: 'Undo', run: () => void deleteAlbum(db, a.id, true).then(reload) });
  }
  reload();
}

export const openSongFromList = (id: string) => router.push(`/song/${id}` as never);
