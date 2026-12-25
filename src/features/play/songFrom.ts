/** A loop you like becomes a new song in the world you're in, marked as an idea. */
import { router } from 'expo-router';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import type { MelodyNote } from '../../core/studio/loop';
import { newId } from '../../core/util/id';
import { currentWorldId } from '../../store/world';
import { toast } from '../../ui/Dialogs';

export async function songFrom(x: { title: string; bpm: number; key: string | null; chords?: string[][]; melody?: MelodyNote[] }) {
  const db = await getDb();
  const { song, sections } = await repo.createSong(db, { title: x.title, world: currentWorldId() });
  await repo.updateSong(db, song.id, { bpm: x.bpm, ...(x.key && { key: x.key }) });
  await repo.updateSection(db, sections[0].id, { bars: (x.chords ?? []).map((chords) => ({ chords })), melody: (x.melody ?? []).map((n) => ({ ...n, id: newId() })) });
  toast('Kept as a new song', { label: 'Open', run: () => router.push(`/song/${song.id}`) });
}
