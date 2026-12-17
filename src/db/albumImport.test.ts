import { describe, expect, it } from 'vitest';
import { openTestDb } from '../test/nodeDb';
import * as repo from './repo';
import { createWorld } from './worlds';
import { applyAlbum, planAlbum, updateChoices } from './albumImport';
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
    // a song with the same title in another world is found too, and marked as being elsewhere
    const bathElsewhere = await repo.createSong(db, { title: 'Bathing Room', sections: [{ kind: 'verse', lines: ['elsewhere'] }] });

    const plan = await planAlbum(db, splitAlbum(PASTE), w.id);
    expect(plan.map((p) => [p.track.title, p.action, p.songId])).toEqual([
      ['Kitchen Light', 'update', kitchen.song.id],
      ['Bathing Room', 'update', bathElsewhere.song.id],
      ['Same Old', 'same', expect.any(String)],
    ]);

    expect(plan[1]).toMatchObject({ otherWorld: true, worldName: 'Open World' });
    expect(plan[0]).toMatchObject({ otherWorld: false, songTitle: 'kitchen light' });
    const done = await applyAlbum(db, plan, w.id);
    expect(done).toMatchObject({ added: 0, updated: 2 });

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
    expect(inWorld.map((s) => s.title).sort()).toEqual(['Same Old', 'kitchen light']);
    // updated where it lives; it is not moved
    const bath = (await repo.loadSong(db, bathElsewhere.song.id))!;
    expect(bath.sections[0].lines[0].text).toBe('steam on the mirror');
    expect((await repo.listSongs(db, { query: 'morning tiles' })).map((s) => s.id)).toEqual([kitchen.song.id]);
  });

  it('gives an untitled track a numbered title', async () => {
    const db = await openTestDb();
    const plan = await planAlbum(db, splitAlbum('Track 4\n[Verse]\nla la'), 'open-world');
    expect(plan[0].track.title).toBe('Track 4');
  });

  it('matches titles loosely: capitals, punctuation, quotes, The, track numbers and (draft)', async () => {
    const db = await openTestDb();
    const w = await createWorld(db, { name: 'Soap' });
    const a = await repo.createSong(db, { title: 'Kitchen Light (draft)', world: w.id });
    const b = await repo.createSong(db, { title: 'Death', world: w.id });
    const c = await repo.createSong(db, { title: "Bathin' Room", world: w.id });
    const plan = await planAlbum(db, splitAlbum('Track 1: "Kitchen light!"\nla\n---\nTrack 2: The Death\nla\n---\nTrack 3: 03. Bathin Room\nla'), w.id);
    expect(plan.map((p) => [p.action, p.songId])).toEqual([
      ['update', a.song.id],
      ['update', b.song.id],
      ['update', c.song.id],
    ]);
  });

  it('finds the song in another world when this world has none, and says which world', async () => {
    const db = await openTestDb();
    const w = await createWorld(db, { name: 'Soap' });
    const elsewhere = await repo.createSong(db, { title: 'Kitchen Light' });
    const plan = await planAlbum(db, splitAlbum('Track 1: Kitchen Light\nnew words'), w.id);
    expect(plan[0]).toMatchObject({ action: 'update', songId: elsewhere.song.id, songTitle: 'Kitchen Light', otherWorld: true });
  });

  it('lets a track update a song chosen by hand, or be skipped', async () => {
    const db = await openTestDb();
    const w = await createWorld(db, { name: 'Soap' });
    const target = await repo.createSong(db, { title: 'Something else entirely', world: w.id, sections: [{ kind: 'verse', lines: ['old'] }] });
    const plan = await planAlbum(db, splitAlbum('Track 1: New Name\nnew words\n---\nTrack 2: Skip Me\nla'), w.id);
    expect(plan.map((p) => p.action)).toEqual(['new', 'new']);
    const chosen = [{ ...plan[0], action: 'update' as const, songId: target.song.id }, { ...plan[1], action: 'skip' as const }];
    const r = await applyAlbum(db, chosen, w.id);
    expect(r).toMatchObject({ added: 0, updated: 1 });
    const doc = (await repo.loadSong(db, target.song.id))!;
    expect(doc.song.title).toBe('Something else entirely');
    expect(doc.sections[0].lines.map((l) => l.text)).toEqual(['new words']);
    expect((await repo.listSongs(db, { world: w.id })).map((s) => s.title)).toEqual(['Something else entirely']);
  });

  it('lists the songs a track could update, closest title first and this world first', async () => {
    const db = await openTestDb();
    const w = await createWorld(db, { name: 'Soap' });
    await repo.createSong(db, { title: 'Zebra', world: w.id });
    await repo.createSong(db, { title: 'Kitchen Lights Out', world: w.id });
    await repo.createSong(db, { title: 'Kitchen', });
    const list = await updateChoices(db, 'Kitchen Light', w.id);
    expect(list.map((s) => s.title)).toEqual(['Kitchen Lights Out', 'Zebra', 'Kitchen']);
  });
});

