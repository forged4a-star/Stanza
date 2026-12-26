/** One copy of everything, made before the quiet page is first shown. No audio in it; recordings are never touched. */
import type { Db } from '../db/driver';
import * as repo from '../db/repo';
import { collectSync, packSync, unpackSync } from './syncFile';

export const COPY_NAME = 'before-quiet-page.stanza-sync';
export const VERSION_NAME = 'Before the quiet page';

export async function copyEverything(db: Db, write: (name: string, bytes: Uint8Array) => Promise<void>, read: (name: string) => Promise<Uint8Array | null>): Promise<number> {
  const { bundle } = await collectSync(db, null, { device: 'phone', prefs: null });
  await write(COPY_NAME, packSync(bundle, new Map()));
  // a copy that can't be read back is no copy
  const back = await read(COPY_NAME);
  if (!back || unpackSync(back).bundle.songs.length !== bundle.songs.length) throw new Error('The safety copy did not save.');
  for (const s of bundle.songs) {
    if ((await repo.listSnapshots(db, s.id)).some((v) => v.label === VERSION_NAME)) continue;
    await repo.createSnapshot(db, s.id, VERSION_NAME);
  }
  return bundle.songs.filter((s) => s.deletedAt === null).length;
}
