import { describe, expect, it } from 'vitest';
import { decodeShare, encodeShare, type Shared, type SharedSong } from '../core/share/code';
import { openTestDb } from '../test/nodeDb';
import * as repo from './repo';
import { addSharedSongs, sharedSong } from './shared';

const song: SharedSong = {
  title: 'Café', key: 'Am', bpm: 77, capo: 3, feel: 'ballad', timeSig: [3, 4],
  sections: [{ kind: 'chorus', label: 'Last', repeats: 2, bars: [['Am', 'F'], ['C']], lines: [{ text: 'one two', chords: [{ syl: 1, chord: 'G' }] }], melody: [{ pitch: 60, start: 0, length: 4 }] }],
};

describe('songs in a share code', () => {
  it('arrive whole in the world you are in, and make the same code again', async () => {
    const db = await openTestDb();
    const [id] = await addSharedSongs(db, [song], 'open-world');
    const doc = (await repo.loadSong(db, id))!;
    expect(doc.song).toMatchObject({ title: 'Café', feel: 'ballad', bpm: 77 });
    expect(doc.sections[0].repeats).toBe(2);
    expect(sharedSong(doc)).toEqual(song);
    expect((decodeShare(encodeShare({ songs: [sharedSong(doc)] })) as Shared).songs).toEqual([song]);
  });
  it('repeats and rhythm survive duplicate, versions and sync', async () => {
    const db = await openTestDb();
    const [id] = await addSharedSongs(db, [song], 'open-world');
    const doc = (await repo.loadSong(db, id))!;
    const twin = await repo.importSongDoc(db, doc);
    expect([twin.song.feel, twin.sections[0].repeats]).toEqual(['ballad', 2]);
    const snap = (await repo.createSnapshot(db, id, 'v1', false))!;
    await repo.updateSection(db, doc.sections[0].id, { repeats: 1 });
    await repo.updateSong(db, id, { feel: '' });
    const back = (await repo.restoreSnapshot(db, snap.id))!;
    expect([back.song.feel, back.sections[0].repeats]).toEqual(['ballad', 2]);
    await repo.replaceSongDoc(db, { ...doc, sections: doc.sections.map((s) => ({ ...s, repeats: 3 })) }, Date.now(), null);
    expect((await repo.loadSong(db, id))!.sections[0].repeats).toBe(3);
  });
  it('an empty song still has somewhere to write', async () => {
    const db = await openTestDb();
    const [id] = await addSharedSongs(db, [{ ...song, sections: [] }], 'open-world');
    expect((await repo.loadSong(db, id))!.sections).toHaveLength(1);
  });
});
