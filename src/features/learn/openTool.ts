/** Takes you from a drill to the place in Stanza where you do it. */
import { router } from 'expo-router';
import { songTool, type SongTool, type Tool } from '../../core/studio/songcraft';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { currentWorldId } from '../../store/world';
import { choose } from '../../ui/Dialogs';
import { startCapture } from '../capture/capture';
import { newSongFromHome } from '../home/blocks';
import { flushSaves } from '../../store/song';

const NEW = '__new';

/** One of your songs, or a new one. Null if you changed your mind. */
export async function pickSong(title: string, not: string[] = []): Promise<string | null> {
  await flushSaves();
  const db = await getDb();
  const songs = (await repo.listSongs(db, {})).filter((s) => !not.includes(s.id)).slice(0, 12);
  const v = await choose(title, [...songs.map((s) => ({ label: s.title || 'Untitled', value: s.id })), { label: 'New song', value: NEW }]);
  return v === NEW ? (await repo.createSong(db, { world: currentWorldId() })).song.id : v;
}

const IN_SONG: Record<SongTool, (id: string) => string> = {
  song: (id) => `/song/${id}?open=song`,
  'song-write': (id) => `/song/${id}`,
  overview: (id) => `/song/${id}?open=shape:overview`,
  energy: (id) => `/song/${id}?open=shape:energy`,
  feeling: (id) => `/song/${id}?open=shape:feeling`,
  contrast: (id) => `/song/${id}?open=shape:contrast`,
  versions: (id) => `/song/${id}?open=versions`,
  arrange: (id) => `/song/${id}?open=arrange`,
  sound: (id) => `/song/${id}?open=sound`,
  music: (id) => `/song/${id}?open=music`,
  takes: (id) => `/song/${id}?open=takes`,
  melody: (id) => `/song/${id}?open=melody`,
  band: (id) => `/band/${id}`,
  autopsy: (id) => `/autopsy/${id}`,
};

export async function openTool(x: Tool): Promise<void> {
  const go = (to: string) => router.push(to as never);
  const inSong = songTool(x);
  if (inSong) {
    const id = await pickSong('Which song?');
    if (id) go(IN_SONG[inSong](id));
  } else if (x === 'new') go(`/song/${(await repo.createSong(await getDb(), { world: currentWorldId() })).song.id}`);
  else if (x === 'draft') await newSongFromHome({ draft: true });
  else if (x === 'record') startCapture({ songId: null, label: 'Idea' });
  else if (x === 'loop') go('/play?tab=loop');
  else if (x === 'cast' || x === 'story') go(`/world/${currentWorldId()}/${x === 'cast' ? 'cast' : 'stories'}`);
  else go(`/${x}`);
}
