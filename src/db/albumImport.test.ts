import { describe, expect, it } from 'vitest';
import { openTestDb } from '../test/nodeDb';
import * as repo from './repo';
import { createWorld } from './worlds';
import { applyAlbum, planAlbum } from './albumImport';
import { splitAlbum } from '../core/lyrics/album';

const PASTE = `Track 1: Kitchen Light
[Verse]
morning on the tiles
*spoken*
[Bridge]
[Not yet written]
---
Track 2: Bathing Room
steam on the mirror
---
Track 3: Same Old
one line`;

describe('importing an album paste', () => {
  it('plans new, updated and unchanged songs by title within the world', async () => {
    const db = await openTestDb();
    const w = await createWorld(db, { name: 'This is Soap' });
    const kitchen = await repo.createSong(db, { title: 'kitchen light', world: w.id, sections: [{ kind: 'verse', lines: ['old words'] }] });
    await repo.createSong(db, { title: 'Same Old', world: w.id, sections: [{ kind: 'verse', lines: ['one line'] }] });
    // a song with the same title in another world is not touched
    await repo.createSong(db, { title: 'Bathing Room', sections: [{ kind: 'verse', lines: ['elsewhere'] }] });

    const plan = await planAlbum(db, splitAlbum(PASTE), w.id);
    expect(plan.map((p) => [p.track.title, p.action, p.songId])).toEqual([
      ['Kitchen Light', 'update', kitchen.song.id],
      ['Bathing Room', 'new', null],
      ['Same Old', 'same', expect.any(String)],
    ]);

    const done = await applyAlbum(db, plan, w.id);
    expect(done).toMatchObject({ added: 1, updated: 1 });

    const k = (await repo.loadSong(db, kitchen.song.id))!;
    expect(k.song.title).toBe('kitchen light');
    expect(k.sections.map((s) => [s.kind, s.lines.map((l) => l.text), s.feeling])).toEqual([
      ['verse', ['morning on the tiles'], 'spoken'],
      ['bridge', [''], 'Not yet written'],
    ]);
    const snaps = await repo.listSnapshots(db, kitchen.song.id);
    expect(snaps.map((s) => s.label)).toEqual(['Before import']);
    const old = (await repo.getSnapshot(db, snaps[0].id))!;
    expect(old.data.sections[0].lines[0].text).toBe('old words');

    const inWorld = await repo.listSongs(db, { world: w.id });
    expect(inWorld.map((s) => s.title).sort()).toEqual(['Bathing Room', 'Same Old', 'kitchen light']);
    const bath = inWorld.find((s) => s.title === 'Bathing Room')!;
    expect((await repo.loadSong(db, bath.id))!.sections[0].lines[0].text).toBe('steam on the mirror');
    expect((await repo.listSongs(db, { query: 'morning tiles' })).map((s) => s.id)).toEqual([kitchen.song.id]);
  });

  it('gives an untitled track a numbered title', async () => {
    const db = await openTestDb();
    const plan = await planAlbum(db, splitAlbum('Track 4\n[Verse]\nla la'), 'open-world');
    expect(plan[0].track.title).toBe('Track 4');
  });
});
