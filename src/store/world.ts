/** The world in use. Songs, ideas and setlists are read and created in it. */
import { getDb } from '../db/client';
import { worldOf } from '../db/worlds';
import { useSettings } from './settings';

export function useWorldId(): string {
  return useSettings((s) => s.world);
}

export function currentWorldId(): string {
  return useSettings.getState().world;
}

/** Opening something takes you into its world, so its background and its lists come with it. */
export function enterWorld(id: string | null | undefined): void {
  if (id && useSettings.getState().world !== id) useSettings.getState().set({ world: id });
}

export async function enterSongWorld(songId: string): Promise<void> {
  enterWorld(await worldOf(await getDb(), 'song', songId));
}
