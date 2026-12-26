import { describe, expect, it } from 'vitest';
import * as repo from '../db/repo';
import { openTestDb } from '../test/nodeDb';
import { COPY_NAME, copyEverything, VERSION_NAME } from './safetyCopy';
import { mergeSync, unpackSync } from './syncFile';

const store = () => {
  const files = new Map<string, Uint8Array>();
  return { files, write: async (n: string, b: Uint8Array) => void files.set(n, b), read: async (n: string) => files.get(n) ?? null };
};

async function phone() {
  const db = await openTestDb();
  const doc = await repo.createSong(db, { title: 'Porch Light' });
  await db.tx((d) => d.run(`UPDATE lines SET text = ? WHERE id = ?`, ['the porch light is on', doc.sections[0].lines[0].id]));
  return { db, id: doc.song.id };
}

describe('the safety copy', () => {
  it('can bring a song back after it is wrecked, on this phone or a new one', async () => {
    const { db, id } = await phone();
    const f = store();
    expect(await copyEverything(db, f.write, f.read)).toBe(1);

    const other = await openTestDb();
    await mergeSync(other, unpackSync(f.files.get(COPY_NAME)!).bundle, { read: f.read, write: f.write, has: async () => false } as never);
    expect((await repo.loadSong(other, id))!.sections[0].lines[0].text).toBe('the porch light is on');

    const versions = await repo.listSnapshots(db, id);
    expect(versions.map((v) => [v.label, v.auto])).toEqual([[VERSION_NAME, false]]);
  });
  it('does not pile up versions when it runs again', async () => {
    const { db, id } = await phone();
    const f = store();
    await copyEverything(db, f.write, f.read);
    await copyEverything(db, f.write, f.read);
    expect(await repo.listSnapshots(db, id)).toHaveLength(1);
  });
  it('fails loudly when the file did not stick', async () => {
    const { db } = await phone();
    await expect(copyEverything(db, async () => {}, async () => null)).rejects.toThrow();
  });
});
