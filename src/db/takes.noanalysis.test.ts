import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { createSerialDb, type SqlParam } from './driver';
import { MIGRATIONS, migrate } from './schema';
import { openTestDb } from '../test/nodeDb';
import * as repo from './repo';

describe('takes are no longer analysed', () => {
  it('a new take is saved as done, never queued', async () => {
    const db = await openTestDb();
    const doc = await repo.createSong(db, { title: 'S' });
    const rec = await repo.addRecording(db, { songId: doc.song.id, title: 't', file: 'a.m4a', mime: 'audio/mp4', durationMs: 10 });
    expect(rec.analysis).toBe('done');
    expect((await repo.getRecording(db, rec.id))!.analysis).toBe('done');
    expect(await db.all(`SELECT id FROM recordings WHERE analysis = 'pending'`)).toEqual([]);
  });

  it('updating clears a take left stuck in the queue', async () => {
    const raw = new DatabaseSync(':memory:');
    const db = createSerialDb({
      exec: async (sql) => void raw.exec(sql),
      run: async (sql, params: SqlParam[] = []) => void raw.prepare(sql).run(...params),
      all: async <T,>(sql: string, params: SqlParam[] = []) => raw.prepare(sql).all(...params) as T[],
      first: async <T,>(sql: string, params: SqlParam[] = []) => (raw.prepare(sql).get(...params) as T) ?? null,
    });
    for (let v = 0; v < 10; v++) raw.exec(MIGRATIONS[v]);
    raw.exec('PRAGMA user_version = 10');
    raw.exec(`INSERT INTO songs (id, title, created_at, updated_at, opened_at) VALUES ('s1', 'Old', 1, 1, 1)`);
    raw.exec(`INSERT INTO recordings (id, song_id, title, file, mime, duration_ms, take_no, created_at, analysis) VALUES ('r1', 's1', 'Verse take 1', 'a.m4a', 'audio/mp4', 9000, 1, 1, 'pending')`);
    await migrate(db);
    expect((await db.first<{ analysis: string }>(`SELECT analysis FROM recordings WHERE id='r1'`))!.analysis).toBe('done');
  });
});
