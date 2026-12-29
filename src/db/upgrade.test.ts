import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { defaultBackground, parseBackground } from '../core/worlds/background';
import { artFiles } from './comics';
import { createSerialDb, type SqlParam } from './driver';
import * as repo from './repo';
import { MIGRATIONS, migrate } from './schema';
import { createWorld, listWorlds, setWorldBackground, worldBackgrounds } from './worlds';

/** a phone that has Stanza 1.1 on it */
async function v11() {
  const raw = new DatabaseSync(':memory:');
  for (let v = 0; v < 11; v++) raw.exec(MIGRATIONS[v]);
  raw.exec('PRAGMA user_version = 11');
  raw.exec(`INSERT INTO worlds (id, name, color, notes, kind, created_at, updated_at, opened_at) VALUES ('w1', 'This is Soap', '#e0795b', 'n', 'world', 1, 1, 1);
    INSERT INTO songs (id, title, status, created_at, updated_at, opened_at, world_id) VALUES ('s1', 'Porch Light', 'draft', 1, 1, 1, 'w1');
    INSERT INTO sections (id, song_id, kind, label, sort, bars) VALUES ('x1', 's1', 'verse', '', 0, '[{"chords":["C"]}]');
    INSERT INTO lines (id, section_id, sort, text) VALUES ('l1', 'x1', 0, 'the porch light is on');`);
  const db = createSerialDb({
    exec: async (sql) => void raw.exec(sql),
    run: async (sql, p: SqlParam[] = []) => void raw.prepare(sql).run(...p),
    all: async <T,>(sql: string, p: SqlParam[] = []) => raw.prepare(sql).all(...p) as T[],
    first: async <T,>(sql: string, p: SqlParam[] = []) => (raw.prepare(sql).get(...p) as T) ?? null,
  });
  await migrate(db);
  return db;
}

describe('installing over Stanza 1.1', () => {
  it('keeps every world and song, and gives each world a background', async () => {
    const db = await v11();
    expect((await listWorlds(db)).map((w) => w.name).sort()).toEqual(['Open World', 'This is Soap']);
    const doc = (await repo.loadSong(db, 's1'))!;
    expect([doc.song.title, doc.sections[0].lines[0].text, doc.sections[0].bars[0].chords[0]]).toEqual(['Porch Light', 'the porch light is on', 'C']);
    for (const w of await worldBackgrounds(db)) expect(parseBackground(w.background, w.id)).toEqual(defaultBackground(w.id));
  });
  it('a painted world stays painted, and its photo goes into sync files', async () => {
    const db = await v11();
    const w = await createWorld(db, { name: 'B' });
    await setWorldBackground(db, w.id, JSON.stringify({ kind: 'photo', photo: 'beach.jpg', dim: 0.2 }));
    const saved = (await worldBackgrounds(db)).find((x) => x.id === w.id)!;
    expect(parseBackground(saved.background, w.id)).toEqual({ kind: 'photo', photo: 'beach.jpg', dim: 0.2 });
    expect(await artFiles(db)).toContain('beach.jpg');
  });
});
