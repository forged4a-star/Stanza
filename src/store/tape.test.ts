import { beforeEach, describe, expect, it, vi } from 'vitest';
import { tapeOf } from '../core/page/tape';
import type { Recording } from '../core/model';
import { openTestDb } from '../test/nodeDb';
import * as repo from '../db/repo';
import { collectSync, mergeSync, packSync, unpackSync } from '../sync/syncFile';

vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) }, Platform: { OS: 'web' } }));
let testDb: Awaited<ReturnType<typeof openTestDb>>;
vi.mock('../db/client', () => ({ getDb: async () => testDb }));

import { flushSaves, useSong } from './song';

const st = () => useSong.getState();
const page = () => st().doc!.sections.map((s) => s.lines.map((l) => l.text));
const line = (s: number, l: number) => st().doc!.sections[s].lines[l].id;
const tape = () => {
  const t = tapeOf(st().doc!, st().recordings, st().clips);
  return st().doc!.sections.map((s) => s.lines.map((l) => (t[l.id] ? [t[l.id].from, t[l.id].to] : null)));
};
const take = async (o: Partial<Recording> = {}) =>
  repo.addRecording(testDb, { songId: st().doc!.song.id, sectionId: null, lineId: null, title: 'T', file: 'f.m4a', mime: 'audio/mp4', durationMs: 9000, ...o });
/** what a fresh start would show */
const reopen = async () => {
  await flushSaves();
  const before = [page(), tape()];
  const id = st().doc!.song.id;
  await st().close();
  await st().open(id);
  await st().reloadRecordings();
  expect([page(), tape()]).toEqual(before);
};
const three = [{ from: 0, to: 2000 }, { from: 2100, to: 5000 }, { from: 5200, to: 9000 }];

const start = async (...parts: string[][]) => {
  testDb ??= await openTestDb();
  for (const x of await repo.listScraps(testDb)) await repo.deleteScrap(testDb, x.id);
  const doc = await repo.createSong(testDb, { title: 'T', sections: parts.map((lines) => ({ kind: 'verse' as const, lines })) });
  await st().close();
  await st().open(doc.song.id);
};
const scraps = async () => (await flushSaves(), (await repo.listScraps(testDb)).map((x) => x.text));

describe('laying a take beside the words', () => {
  it('a blank song: one line per phrase, and the keyboard is left alone', async () => {
    await start(['']);
    st().layTake(await take(), three, null);
    expect(page()).toEqual([['', '', '']]);
    expect(tape()).toEqual([[[0, 2000], [2100, 5000], [5200, 9000]]]);
    expect(st().focus).toBeNull();
    await reopen();
  });
  it('on a line with words: the whole take, and the newest one shows', async () => {
    await start(['one', 'two']);
    st().layTake(await take(), three, line(0, 1));
    expect(page()).toEqual([['one', 'two']]);
    expect(tape()).toEqual([[null, [0, 9000]]]);
    const next = await take();
    st().layTake(next, [{ from: 5, to: 900 }], line(0, 1));
    expect(tape()).toEqual([[null, [5, 900]]]);
    expect(st().recordings).toHaveLength(2);
    await reopen();
  });
  it('on an empty line: phrases run on from there, using empty lines and never words', async () => {
    await start(['one', '', '', 'four']);
    st().layTake(await take(), three, line(0, 1));
    expect(page()).toEqual([['one', '', '', '', 'four']]);
    expect(tape()[0].map(Boolean)).toEqual([false, true, true, true, false]);
    await reopen();
  });
  it('with no line in a song that has words: a new part at the end', async () => {
    await start(['one']);
    st().layTake(await take(), three, null);
    expect(page()).toEqual([['one'], ['', '', '']]);
    expect(st().doc!.sections[1].label).toBe('Just sung');
    await flushSaves();
    expect((await repo.listRecordings(testDb, st().doc!.song.id))[0].sectionId).toBe(st().doc!.sections[1].id);
    await reopen();
  });
});

describe('marking where a line ends', () => {
  it('the rest goes to the next line, and only makes a line when there is none free', async () => {
    await start(['one', 'two']);
    st().layTake(await take(), [{ from: 0, to: 9000 }], line(0, 0));
    expect(st().splitTape(line(0, 0), 3000)).toBe(line(0, 1));
    st().splitTape(line(0, 1), 6000);
    expect(page()).toEqual([['one', 'two', '']]);
    expect(tape()).toEqual([[[0, 3000], [3000, 6000], [6000, 9000]]]);
    expect(st().splitTape(line(0, 0), 100)).toBeNull();
    await reopen();
  });
  it('Backspace on the empty line joins the tape again; typing keeps it', async () => {
    await start(['']);
    st().layTake(await take(), three, null);
    const s = st().doc!.sections[0].id;
    st().setSectionText(s, 'first words\n\n');
    expect(tape()[0]).toEqual([[0, 2000], [2100, 5000], [5200, 9000]]);
    st().setSectionText(s, 'first words\n');
    expect(tape()[0]).toEqual([[0, 2000], [2100, 9000]]);
    await reopen();
  });
  it('deleting words does not make the line above longer', async () => {
    await start(['', '']);
    st().layTake(await take(), three.slice(0, 2), null);
    const s = st().doc!.sections[0].id;
    st().setSectionText(s, 'one\nsomething else');
    st().setSectionText(s, 'one');
    expect(tape()[0]).toEqual([[0, 2000]]);
  });
});

describe('cutting a line away', () => {
  it('keeps the words, and undo brings back line, chords and tape', async () => {
    await start(['one', 'two', 'three']);
    st().layTake(await take(), [{ from: 0, to: 9000 }], line(0, 1));
    st().setLineChords(line(0, 1), [{ syl: 0, chord: 'G' }]);
    const before = JSON.stringify(st().doc!.sections[0].lines[1]);
    const undo = st().cutLine(line(0, 1))!;
    expect(page()).toEqual([['one', 'three']]);
    expect(await scraps()).toEqual(['two']);
    await reopen();
    undo();
    expect(JSON.stringify(st().doc!.sections[0].lines[1])).toBe(before);
    expect(tape()[0][1]).toEqual([0, 9000]);
    expect(await scraps()).toEqual([]);
    await reopen();
  });
  it('the only line of a part is emptied, and comes back whole', async () => {
    await start(['only']);
    st().layTake(await take(), [{ from: 0, to: 9000 }], line(0, 0));
    const undo = st().cutLine(line(0, 0))!;
    expect([page(), tape()]).toEqual([[['']], [[null]]]);
    expect(await scraps()).toEqual(['only']);
    undo();
    expect([page(), tape()]).toEqual([[['only']], [[[0, 9000]]]]);
    expect(await scraps()).toEqual([]);
    await reopen();
  });
  it('a locked line stays', async () => {
    await start(['one', 'two']);
    st().toggleLock(line(0, 0));
    expect(st().cutLine(line(0, 0))).toBeNull();
    expect(page()).toEqual([['one', 'two']]);
  });
});

it('the tape travels in a sync file, and goes when its take is deleted', async () => {
  await start(['one']);
  const r = await take();
  st().layTake(r, three, line(0, 0));
  await flushSaves();
  const id = st().doc!.song.id;
  const { bundle, audio } = await collectSync(testDb, null, { device: 'P', prefs: null });
  const other = await openTestDb();
  await mergeSync(other, unpackSync(packSync(bundle, audio)).bundle, { audio, blobs: null });
  expect(await repo.loadTape(other, id)).toEqual(await repo.loadTape(testDb, id));
  expect(Object.keys(await repo.loadTape(other, id))).toHaveLength(1);
  await repo.deleteRecording(other, r.id);
  expect(await repo.loadTape(other, id)).toEqual({});
});

describe('a line from an older draft', () => {
  const fresh = async () => {
    await flushSaves();
    const id = st().doc!.song.id;
    const snap = await repo.createSnapshot(testDb, id, 'then');
    return (await repo.getSnapshot(testDb, snap!.id))!.data.sections;
  };
  it('goes back between its old neighbours, and undo takes it out', async () => {
    const s = st().doc!.sections[0].id;
    st().setSectionText(s, 'one\ntwo\nthree');
    const old = await fresh();
    st().setLineChords(line(0, 1), [{ syl: 0, chord: 'G' }]);
    st().setSectionText(s, 'one\nthree');
    const got = st().bringBack(old, old[0].lines[1].id)!;
    expect(page()[0]).toEqual(['one', 'two', 'three']);
    await reopen();
    expect(page()[0]).toEqual(['one', 'two', 'three']);
    got.undo();
    expect(page()[0]).toEqual(['one', 'three']);
  });
  it('puts old words back and keeps the new ones as another wording', async () => {
    const s = st().doc!.sections[0].id;
    st().setSectionText(s, 'one\ntwo');
    const old = await fresh();
    st().setLineText(line(0, 1), 'two, but better');
    const got = st().bringBack(old, line(0, 1))!;
    expect(st().doc!.sections[0].lines[1]).toMatchObject({ text: 'two', alts: ['two, but better'] });
    await reopen();
    expect(st().doc!.sections[0].lines[1]).toMatchObject({ text: 'two', alts: ['two, but better'] });
    got.undo();
    expect(st().doc!.sections[0].lines[1]).toMatchObject({ text: 'two, but better', alts: [] });
  });
  it('never writes over a locked line', async () => {
    const s = st().doc!.sections[0].id;
    st().setSectionText(s, 'one');
    const old = await fresh();
    st().setLineText(line(0, 0), 'kept');
    st().toggleLock(line(0, 0));
    st().bringBack(old, line(0, 0));
    expect(page()[0]).toEqual(['kept', 'one']);
  });
  it('still comes back when its whole part was deleted', async () => {
    const part = st().addSection('verse', undefined, ['from the lost verse']);
    const old = await fresh();
    st().deleteSection(part);
    expect(st().bringBack(old, old[1].lines[0].id)).not.toBeNull();
    expect(page()[0]).toContain('from the lost verse');
  });
});
