import { describe, expect, it } from 'vitest';
import { LESSONS } from './content';
import { freshStudio } from './progress';
import { finishLesson, isKnown, reviewPlan } from './review';
import { hearPhrase } from './phrase';
import { searchLearn } from './searchLearn';
import { craftDone, craftGate, LEVELS, nextCraft, SONGCRAFT, songTool } from './songcraft';
import { AUTOPSY_LAYERS, autopsyProgress, cleanSongNotes } from './songNotes';
import { cleanStudio, mergeStudio } from './progress';
import { Plan } from './plan';

const at = (no: string) => SONGCRAFT.find((l) => l.no === no)!;
const pass = (s: ReturnType<typeof freshStudio>, ...nos: string[]) => nos.forEach((n) => (s.done[at(n).id] = 1));

describe('songwriting lessons', () => {
  it('are the 59 on the list, in five levels', () => {
    expect(LEVELS.map((_, u) => SONGCRAFT.filter((l) => l.u === u).length)).toEqual([11, 13, 12, 12, 11]);
    expect(new Set([...SONGCRAFT, ...LESSONS].map((l) => l.id)).size).toBe(59 + LESSONS.length);
    LEVELS.forEach((_, u) => expect(SONGCRAFT.filter((l) => l.u === u).map((l) => !!l.project)).toEqual(SONGCRAFT.filter((l) => l.u === u).map((_l, i, a) => i === a.length - 1)));
  });
  it('each has an idea, what it covers, a drill with somewhere to do it, and a check or another way to finish', () => {
    for (const l of SONGCRAFT) {
      expect(l.sum && l.drill && l.covers.length >= 3 && l.tools.length, l.no).toBeTruthy();
      expect(!!l.quiz.length, l.no).toBe(!l.finish);
      if (!l.finish) expect(l.listen.length, l.no).toBeGreaterThan(0);
    }
  });
  it('every question has one marked answer, a reason, its own wording, and clips that play', () => {
    for (const l of SONGCRAFT) {
      expect(new Set(l.quiz.map((q) => q[0])).size, l.no).toBe(l.quiz.length);
      for (const q of l.quiz) {
        expect(new Set(q[1]).size, q[0]).toBe(q[1].length);
        expect(q[1][q[2]] && q[3], q[0]).toBeTruthy();
        for (const h of q[6] ?? []) for (const e of hearPhrase(h[1], h[2])) expect(Number.isFinite(e.t) && (e.m ?? []).every(Number.isFinite), h[1]).toBe(true);
      }
    }
  });
  it('builds only on earlier lessons, and links to chord lessons that exist', () => {
    SONGCRAFT.forEach((l, i) => {
      for (const p of l.pre ?? []) expect(SONGCRAFT.findIndex((x) => x.id === p), `${l.no} ${p}`).toSatisfy((n: number) => n >= 0 && n < i);
      for (const c of l.chords ?? []) expect(LESSONS.some((x) => x.id === c)).toBe(true);
    });
  });
});

describe('unlocking', () => {
  it('lets you skip ahead by up to two', () => {
    const s = freshStudio();
    expect(['1.1', '1.2', '1.3', '1.4'].map((n) => craftGate(s, at(n)).open)).toEqual([true, true, true, false]);
    pass(s, '1.2');
    expect([craftGate(s, at('1.4')).open, craftGate(s, at('1.5')).open]).toEqual([true, false]);
    expect(nextCraft(s)?.no).toBe('1.1');
  });
  it('opens a level when every quiz before it is passed and its last drill is done', () => {
    const s = freshStudio();
    for (const l of SONGCRAFT.filter((x) => x.u === 0)) s.done[l.id] = 1;
    expect(craftGate(s, at('2.1'))).toMatchObject({ open: false, why: expect.stringContaining('drill') });
    expect(nextCraft(s)?.no).toBe('1.11');
    s.drills[at('1.11').id] = 1;
    expect(craftGate(s, at('2.1')).open).toBe(true);
    expect(craftGate(s, at('3.1'))).toMatchObject({ open: false });
    expect(nextCraft(s)?.no).toBe('2.1');
  });
  it('never locks a lesson you have finished', () => {
    const s = freshStudio();
    pass(s, '4.2');
    expect(craftGate(s, at('4.2')).open).toBe(true);
  });
  it('is complete only with the last project done', () => {
    const s = freshStudio();
    for (const l of SONGCRAFT) s.done[l.id] = 1;
    for (const l of SONGCRAFT) if (l.project) s.drills[l.id] = 1;
    expect([craftDone(s), nextCraft(s)]).toEqual([59, null]);
  });
});

describe('the rest of Learn knows them', () => {
  it('a missed question comes back in the daily review', () => {
    const s = freshStudio();
    const L = at('1.5');
    finishLesson(s, L, new Map(L.quiz.map((_, i) => [i, i !== 0])));
    expect(s.done[L.id]).toBeUndefined();
    const key = Plan.key(L.id, L.quiz[0][0]);
    expect(isKnown(key)).toBe(true);
    expect(reviewPlan(s).keys).toContain(key);
  });
  it('search finds them', () => {
    expect(searchLearn('prosody').some((h) => h.route === `/learn/lesson/${at('2.9').id}`)).toBe(true);
  });
  it('drills and the capstone are kept, and two devices combine', () => {
    const a = cleanStudio({ drills: { x: 1, y: 'no' }, two: { a: 's1', b: 's2', cold: true, shared: 'a bell', t: 5 } });
    expect(a.drills).toEqual({ x: 1 });
    const b = cleanStudio({ drills: { z: 1 }, two: { a: 's3', t: 2 } });
    const m = mergeStudio(b, a);
    expect(m.drills).toEqual({ x: 1, z: 1 });
    expect(m.two).toMatchObject({ a: 's1', shared: 'a bell' });
    expect(cleanStudio({ done: { a: 1 } }).drills).toEqual({});
  });
  it('knows which tools need a song first', () => {
    expect(songTool('energy')).toBe('energy');
    expect(songTool('inbox')).toBeNull();
  });
});

describe('song notes', () => {
  it('reads anything saved before without breaking', () => {
    expect(cleanSongNotes(null)).toEqual({ feeling: '', notes: '', layers: {}, best: '', worst: '', changes: ['', '', ''], changed: false });
    expect(cleanSongNotes({ feeling: 'x', layers: { rhythm: 'a', bogus: 3 }, changes: ['one'] })).toMatchObject({ feeling: 'x', layers: { rhythm: 'a' }, changes: ['one', '', ''] });
  });
  it('the autopsy is finished when every box is full, the change is made, and there is a recording', () => {
    const n = cleanSongNotes({ feeling: '', best: 'a', worst: 'b', changes: ['1', '2', '3'], changed: true, layers: Object.fromEntries(AUTOPSY_LAYERS.map((l) => [l.id, 'x'])) });
    expect(AUTOPSY_LAYERS).toHaveLength(15);
    expect(autopsyProgress(n, 1)).toMatchObject({ filled: 20, total: 20, done: true });
    expect(autopsyProgress(n, 0).done).toBe(false);
    expect(autopsyProgress({ ...n, worst: '  ' }, 1)).toMatchObject({ filled: 19, done: false });
    expect(autopsyProgress({ ...n, changed: false }, 1).done).toBe(false);
  });
});
