import { describe, expect, it } from 'vitest';
import { openTestDb } from '../test/nodeDb';
import * as st from './studies';
import { listSongs } from './repo';

describe('study shelf', () => {
  it('keeps pasted songs apart from your own, with edit, delete and undo', async () => {
    const db = await openTestDb();
    const a = await st.addStudy(db, { title: '  Porch Light ', artist: 'Someone', text: 'line one\nline two' });
    expect(a.title).toBe('Porch Light');
    expect(await listSongs(db)).toEqual([]);
    await st.updateStudy(db, a.id, { notes: 'the pre-chorus is only three words a line' });
    expect((await st.getStudy(db, a.id))!.notes).toMatch(/three words/);
    expect((await st.listStudies(db)).map((x) => [x.title, x.lines])).toEqual([['Porch Light', 2]]);
    await st.deleteStudy(db, a.id);
    expect(await st.listStudies(db)).toEqual([]);
    await st.restoreStudy(db, a.id);
    expect((await st.listStudies(db)).length).toBe(1);
  });

  it('an untitled paste takes its title from a Title: line or its first line', async () => {
    const db = await openTestDb();
    expect((await st.addStudy(db, { title: '', text: 'Title: Spin Cycle\nround and round' })).title).toBe('Spin Cycle');
    expect((await st.addStudy(db, { title: '', text: '\n\nround and round we go\nagain' })).title).toBe('round and round we go');
    expect((await st.addStudy(db, { title: '', text: '' })).title).toBe('Untitled study');
  });
});
