/** The notes about one song, saved as you type. */
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { SongNotes } from '../../core/studio/songNotes';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';

let saving: Promise<unknown> = Promise.resolve();

export function useSongNotes(songId: string): { n: SongNotes | null; set: (patch: Partial<SongNotes>) => void } {
  const [n, setN] = useState<SongNotes | null>(null);
  // read again on return: the song page and the autopsy can both be open on one song
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void saving.then(async () => {
        const got = await repo.getSongNotes(await getDb(), songId);
        if (live) setN(got);
      });
      return () => void (live = false);
    }, [songId])
  );
  const set = useCallback(
    (patch: Partial<SongNotes>) => {
      setN((o) => o && { ...o, ...patch, layers: { ...o.layers, ...patch.layers } });
      saving = saving.then(async () => repo.patchSongNotes(await getDb(), songId, patch)).catch(() => {});
    },
    [songId]
  );
  return { n, set };
}
