import { describe, expect, it } from 'vitest';
import * as repo from '../db/repo';
import { openTestDb } from '../test/nodeDb';
import * as worlds from '../db/worlds';
import * as comics from '../db/comics';
import * as stories from '../db/stories';
import { collectSync, mergeSync, packSync, unpackSync, type SyncBlobs } from './syncFile';

/** an in-memory audio store, like the phone's files */
function memBlobs(init: Record<string, number[]> = {}): SyncBlobs & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>(Object.entries(init).map(([k, v]) => [k, new Uint8Array(v)]));
  return {
    files,
    read: async (n) => files.get(n) ?? null,
    write: async (n, b) => void files.set(n, b),
    has: async (n) => files.has(n),
  };
}

async function deviceWithSong(title = 'Porch Light', words = 'the porch light is on') {
  const db = await openTestDb();
  const doc = await repo.createSong(db, { title });
  await db.tx(async (d) => {
    await d.run(`UPDATE lines SET text = ? WHERE id = ?`, [words, doc.sections[0].lines[0].id]);
  });
  const rec = await repo.addRecording(db, { songId: doc.song.id, sectionId: null, lineId: null, title: 'Take 1', file: 'take1.m4a', mime: 'audio/mp4', durationMs: 1200 });
  const blobs = memBlobs({ 'take1.m4a': [1, 2, 3, 4] });
  return { db, doc, rec, blobs };
}

const setUpdated = (db: Awaited<ReturnType<typeof openTestDb>>, id: string, at: number) => db.raw.prepare(`UPDATE songs SET updated_at = ? WHERE id = ?`).run(at, id);
const words = async (db: Awaited<ReturnType<typeof openTestDb>>, id: string) => (await repo.loadSong(db, id))!.sections[0].lines[0].text;

/** export from one device and read it back, through the real zip */
async function roundTrip(db: Awaited<ReturnType<typeof openTestDb>>, blobs: SyncBlobs, prefs: Record<string, unknown> | null = null) {
  const { bundle, audio } = await collectSync(db, blobs, { device: 'Phone', prefs });
  return unpackSync(packSync(bundle, audio));
}

describe('sync file', () => {
  it('copies every song, take and its audio to an empty device', async () => {
    const a = await deviceWithSong();
    await repo.createSetlist?.(a.db, 'Friday');
    const file = await roundTrip(a.db, a.blobs);
    const b = await openTestDb();
    const bBlobs = memBlobs();
    const r = await mergeSync(b, file.bundle, { audio: file.audio, blobs: bBlobs });
    expect(r.songsAdded).toBe(1);
    expect(await words(b, a.doc.song.id)).toBe('the porch light is on');
    expect((await repo.listRecordings(b, a.doc.song.id)).map((x) => x.title)).toEqual(['Take 1']);
    expect([...(bBlobs.files.get('take1.m4a') ?? [])]).toEqual([1, 2, 3, 4]);
    expect(r.audioCopied).toBe(1);
  });

  it('combines learning progress from both devices', async () => {
    const a = await openTestDb();
    const b = await openTestDb();
    await repo.setSetting(a, 'studio', { done: { staff: 1 }, gone: { m1: 1 } });
    await repo.setSetting(b, 'studio', { done: { keys: 1 }, macros: { m1: { name: 'x', n: [60], o: 0, t: 1 } } });
    const file = await roundTrip(a, memBlobs());
    await mergeSync(b, file.bundle, { audio: file.audio, blobs: null });
    expect(await repo.getSetting(b, 'studio', null)).toMatchObject({ done: { staff: 1, keys: 1 }, macros: {} });
    const again = await mergeSync(b, file.bundle, { audio: file.audio, blobs: null });
    expect(again.rowsUpdated).toBe(0);
  });

  it('importing the same file twice changes nothing the second time', async () => {
    const a = await deviceWithSong();
    const file = await roundTrip(a.db, a.blobs);
    const b = await openTestDb();
    const bBlobs = memBlobs();
    await mergeSync(b, file.bundle, { audio: file.audio, blobs: bBlobs });
    const again = await mergeSync(b, file.bundle, { audio: file.audio, blobs: bBlobs });
    expect(again).toMatchObject({ songsAdded: 0, songsUpdated: 0, audioCopied: 0, snapshots: 0 });
  });

  it('a newer song from the file replaces yours, and yours is kept as a version', async () => {
    const a = await deviceWithSong();
    const b = await openTestDb();
    const first = await roundTrip(a.db, a.blobs);
    await mergeSync(b, first.bundle, { audio: first.audio, blobs: memBlobs() });
    // B edits (older), then A edits (newer)
    const lineId = a.doc.sections[0].lines[0].id;
    b.raw.prepare(`UPDATE lines SET text = ? WHERE id = ?`).run('tablet words', lineId);
    setUpdated(b, a.doc.song.id, 1000);
    a.db.raw.prepare(`UPDATE lines SET text = ? WHERE id = ?`).run('phone words', lineId);
    setUpdated(a.db, a.doc.song.id, 2000);
    const file = await roundTrip(a.db, a.blobs);
    const r = await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    expect(r).toMatchObject({ songsUpdated: 1, snapshots: 1 });
    expect(await words(b, a.doc.song.id)).toBe('phone words');
    const snaps = await repo.listSnapshots(b, a.doc.song.id);
    expect(snaps.some((s) => /Phone/.test(s.label))).toBe(true);
  });

  it('keeps your song when yours is newer', async () => {
    const a = await deviceWithSong();
    const b = await openTestDb();
    const first = await roundTrip(a.db, a.blobs);
    await mergeSync(b, first.bundle, { audio: first.audio, blobs: memBlobs() });
    const lineId = a.doc.sections[0].lines[0].id;
    b.raw.prepare(`UPDATE lines SET text = ? WHERE id = ?`).run('tablet words', lineId);
    setUpdated(b, a.doc.song.id, 5000);
    a.db.raw.prepare(`UPDATE lines SET text = ? WHERE id = ?`).run('phone words', lineId);
    setUpdated(a.db, a.doc.song.id, 2000);
    const file = await roundTrip(a.db, a.blobs);
    const r = await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    expect(r).toMatchObject({ songsUpdated: 0, songsKept: 1 });
    expect(await words(b, a.doc.song.id)).toBe('tablet words');
  });

  it('a song deleted later on the other device goes to the trash here', async () => {
    const a = await deviceWithSong();
    const b = await openTestDb();
    const first = await roundTrip(a.db, a.blobs);
    await mergeSync(b, first.bundle, { audio: first.audio, blobs: memBlobs() });
    setUpdated(b, a.doc.song.id, 1000);
    await repo.trashSong(a.db, a.doc.song.id);
    const file = await roundTrip(a.db, a.blobs);
    await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    expect((await repo.loadSong(b, a.doc.song.id))!.song.deletedAt).not.toBeNull();
  });

  it('brings ideas, scrapyard lines and writing history along without duplicating them', async () => {
    const a = await deviceWithSong();
    a.db.raw.prepare(`INSERT INTO ideas (id, kind, text, recording_id, created_at, used_in_song_id) VALUES ('i1', 'text', 'a hook about rain', NULL, 5, NULL)`).run();
    a.db.raw.prepare(`INSERT INTO edit_log (song_id, at, kind, data) VALUES (?, 7, 'line', '{}')`).run(a.doc.song.id);
    const file = await roundTrip(a.db, a.blobs);
    const b = await openTestDb();
    const r1 = await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    expect(b.raw.prepare(`SELECT count(*) AS n FROM ideas`).get()).toEqual({ n: 1 });
    expect(b.raw.prepare(`SELECT count(*) AS n FROM edit_log`).get()).toEqual({ n: 1 });
    expect(r1.rowsAdded).toBeGreaterThanOrEqual(2);
  });

  it('a newer setlist replaces the older one, with its songs', async () => {
    const a = await deviceWithSong();
    a.db.raw.prepare(`INSERT INTO setlists (id, name, created_at, updated_at) VALUES ('s1', 'Friday', 1, 9)`).run();
    a.db.raw.prepare(`INSERT INTO setlist_items (id, setlist_id, song_id, sort, transpose, note) VALUES ('it1', 's1', ?, 0, 2, '')`).run(a.doc.song.id);
    const b = await openTestDb();
    const other = await repo.createSong(b, { title: 'Only on the tablet' });
    b.raw.prepare(`INSERT INTO setlists (id, name, created_at, updated_at) VALUES ('s1', 'Old name', 1, 3)`).run();
    b.raw.prepare(`INSERT INTO setlist_items (id, setlist_id, song_id, sort, transpose, note) VALUES ('old', 's1', ?, 0, 0, '')`).run(other.song.id);
    const file = await roundTrip(a.db, a.blobs);
    await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    expect(b.raw.prepare(`SELECT name FROM setlists WHERE id = 's1'`).get()).toEqual({ name: 'Friday' });
    expect(b.raw.prepare(`SELECT id, transpose FROM setlist_items WHERE setlist_id = 's1'`).all()).toEqual([{ id: 'it1', transpose: 2 }]);
  });

  it('never copies device settings such as the sync key; look and layout only when asked', async () => {
    const a = await deviceWithSong();
    a.db.raw.prepare(`INSERT INTO settings (key, value) VALUES ('sync', '{"token":"secret"}')`).run();
    const prefs = { look: 'fog', modules: {} };
    const file = await roundTrip(a.db, a.blobs, prefs);
    expect(JSON.stringify(file.bundle)).not.toContain('secret');
    expect(file.bundle.prefs).toEqual(prefs);
    const b = await openTestDb();
    const r = await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    expect(b.raw.prepare(`SELECT count(*) AS n FROM settings WHERE key = 'sync'`).get()).toEqual({ n: 0 });
    expect(r.prefs).toEqual(prefs);
  });

  it('a row about a song missing on both devices is skipped, the rest still arrives', async () => {
    const a = await deviceWithSong();
    const file = await roundTrip(a.db, a.blobs);
    file.bundle.tables.coach_runs = [
      { id: 'c1', song_id: 'gone', section_id: 's', score: 50, data: '{}', created_at: 1 },
      { id: 'c2', song_id: a.doc.song.id, section_id: null, score: 50, data: '{}', created_at: 1 },
    ];
    const b = await openTestDb();
    const r = await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    expect(r.rowsSkipped).toBe(2);
    expect(r.songsAdded).toBe(1);
  });

  it('carries worlds and characters', async () => {
    const a = await deviceWithSong();
    const soap = await worlds.createWorld(a.db, { name: 'This is Soap', color: '#3fa7c4' });
    await worlds.saveEntity(a.db, { worldId: soap.id, kind: 'character', name: 'Soap', role: 'lead' });
    await worlds.moveToWorld(a.db, 'song', a.doc.song.id, soap.id);
    await repo.addIdea(a.db, 'text', 'bubbles', null, soap.id);
    const k = await worlds.createCollection(a.db, worlds.OPEN_WORLD, 'Maybe');
    const loose = await repo.addIdea(a.db, 'text', 'loose');
    await worlds.addToCollection(a.db, k, 'idea', loose.id);
    const file = await roundTrip(a.db, a.blobs);
    const b = await openTestDb();
    await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    expect((await worlds.listWorlds(b)).map((w) => w.name)).toEqual(['Open World', 'This is Soap']);
    expect((await worlds.listEntities(b, soap.id)).map((e) => [e.name, e.role])).toEqual([['Soap', 'lead']]);
    expect((await repo.listSongs(b, { world: soap.id })).map((s) => s.id)).toEqual([a.doc.song.id]);
    expect((await repo.listIdeas(b, false, soap.id)).map((i) => i.text)).toEqual(['bubbles']);
    expect(await worlds.collectionItems(b, k)).toEqual([{ type: 'idea', id: loose.id }]);
    // a second import adds nothing
    const again = await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    expect(again).toMatchObject({ rowsAdded: 0, rowsUpdated: 0, songsUpdated: 0 });
  });

  it('carries comics, their pages, panels, lines and attached art', async () => {
    const a = await deviceWithSong();
    const soap = await worlds.createWorld(a.db, { name: 'This is Soap' });
    const comic = await comics.createComic(a.db, { world: soap.id, title: 'Issue 1', manga: true });
    const page = (await comics.loadComic(a.db, comic.id))!.pages[0];
    await comics.updatePanel(a.db, page.panels[0].id, { description: 'Laundromat', art: 'art-1.png' });
    await comics.updatePage(a.db, page.id, { art: 'page-1.png' });
    const line = await comics.addLine(a.db, page.panels[0].id, 'sfx');
    await comics.updateLine(a.db, line.id, { text: 'THUNK' });
    a.blobs.files.set('art-1.png', new Uint8Array([9, 9]));
    a.blobs.files.set('page-1.png', new Uint8Array([7]));
    const file = await roundTrip(a.db, a.blobs);
    const b = await openTestDb();
    const bBlobs = memBlobs();
    await mergeSync(b, file.bundle, { audio: file.audio, blobs: bBlobs });
    const got = (await comics.loadComic(b, comic.id))!;
    expect(got.comic).toMatchObject({ title: 'Issue 1', manga: true, worldId: soap.id });
    expect(got.pages[0]).toMatchObject({ art: 'page-1.png' });
    expect(got.pages[0].panels[0]).toMatchObject({ description: 'Laundromat', art: 'art-1.png' });
    expect(got.pages[0].panels[0].lines.map((l) => l.text)).toEqual(['THUNK']);
    expect([...(bBlobs.files.get('art-1.png') ?? [])]).toEqual([9, 9]);
    expect([...(bBlobs.files.get('page-1.png') ?? [])]).toEqual([7]);
    // a panel deleted on one device is deleted on the other, and nothing is cut away
    await comics.deletePanel(a.db, page.panels[0].id);
    const file2 = await roundTrip(a.db, a.blobs);
    await mergeSync(b, file2.bundle, { audio: file2.audio, blobs: bBlobs });
    expect((await comics.loadComic(b, comic.id))!.pages[0].panels).toHaveLength(0);
    expect((await comics.loadComic(b, comic.id))!.pages).toHaveLength(1);
  });

  it('carries stories: the manuscript, versions, the plot map and links', async () => {
    const a = await deviceWithSong();
    const soap = await worlds.createWorld(a.db, { name: 'This is Soap' });
    const st = await stories.createStory(a.db, { world: soap.id, title: 'The Long Wash' });
    const f = await stories.addNode(a.db, st.id, { kind: 'folder', title: 'Part one' });
    const sec = await stories.addNode(a.db, st.id, { kind: 'section', title: 'Scene 1', parentId: f.id });
    await stories.updateNode(a.db, sec.id, { prose: 'my own words here' });
    await stories.saveVersion(a.db, sec.id, 'First');
    await stories.applyTemplate(a.db, st.id, 'three-act');
    const beat = (await stories.loadPlot(a.db, st.id))[0].beats[0];
    await stories.link(a.db, soap.id, { type: 'beat', id: beat.id }, { type: 'section', id: sec.id });
    const file = await roundTrip(a.db, a.blobs);
    const b = await openTestDb();
    await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    expect(await stories.listStories(b, soap.id)).toMatchObject([{ title: 'The Long Wash', sections: 1, words: 4 }]);
    const tree = await stories.loadTree(b, st.id);
    expect(tree[0].children[0].prose).toBe('my own words here');
    expect((await stories.listVersions(b, sec.id)).map((v) => v.label)).toEqual(['First']);
    expect((await stories.loadPlot(b, st.id)).map((x) => x.beats.length)).toEqual([2, 3, 2]);
    expect(await stories.linksOf(b, { type: 'section', id: sec.id })).toEqual([{ type: 'beat', id: beat.id }]);
    // a section deleted there is deleted here
    await stories.deleteNode(a.db, sec.id);
    const file2 = await roundTrip(a.db, a.blobs);
    await mergeSync(b, file2.bundle, { audio: file2.audio, blobs: memBlobs() });
    expect((await stories.loadTree(b, st.id))[0].children).toEqual([]);
  });

  it('a song moved to a world on the other device moves here too', async () => {
    const a = await deviceWithSong();
    const b = await openTestDb();
    let file = await roundTrip(a.db, a.blobs);
    await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    const w = await worlds.createWorld(a.db, { name: 'Later' });
    await worlds.moveToWorld(a.db, 'song', a.doc.song.id, w.id);
    file = await roundTrip(a.db, a.blobs);
    await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    expect((await repo.listSongs(b, { world: w.id })).length).toBe(1);
  });

  it('unknown world ids fall back to Open World', async () => {
    const a = await deviceWithSong();
    const file = await roundTrip(a.db, a.blobs);
    file.bundle.songs[0].worldId = 'gone';
    (file.bundle.tables.ideas ??= []).push({ id: 'i9', kind: 'text', text: 'orphan', recording_id: null, created_at: 5, used_in_song_id: null, world_id: 'gone' });
    const b = await openTestDb();
    await mergeSync(b, file.bundle, { audio: file.audio, blobs: memBlobs() });
    expect((await repo.listSongs(b, { world: worlds.OPEN_WORLD })).length).toBe(1);
    expect((await repo.listIdeas(b, false, worlds.OPEN_WORLD)).map((i) => i.text)).toEqual(['orphan']);
  });

  it('rejects a file that is not a Stanza sync file', () => {
    expect(() => unpackSync(new Uint8Array([1, 2, 3]))).toThrow(/sync file/i);
  });
});
