import { describe, expect, it } from 'vitest';
import { cleanStudio, freshStudio, mergeStudio, streak, tally } from './progress';

describe('progress from two devices', () => {
  it('only ever adds up', () => {
    const a = freshStudio();
    const b = freshStudio();
    a.done = { staff: 1 };
    b.done = { keys: 1 };
    a.quiz = { staff: 1 };
    b.quiz = { staff: 3 };
    a.stats = { chords: { maj: [3, 5] } };
    b.stats = { chords: { maj: [6, 9], min: [1, 1] } };
    a.days = { '2026-12-01': 4 };
    b.days = { '2026-12-01': 9, '2026-12-02': 1 };
    a.rev = { k: { b: 2, due: 50, t: 100 } };
    b.rev = { k: { b: 0, due: 40, t: 200 } };
    const m = mergeStudio(a, b);
    expect(m.done).toEqual({ staff: 1, keys: 1 });
    expect(m.quiz.staff).toBe(3);
    expect(m.stats.chords).toEqual({ maj: [6, 9], min: [1, 1] });
    expect(m.days).toEqual({ '2026-12-01': 9, '2026-12-02': 1 });
    expect(m.rev.k.t).toBe(200);
    expect(mergeStudio(b, a)).toMatchObject({ done: m.done, quiz: m.quiz, stats: m.stats, days: m.days, rev: m.rev });
  });
  it('keeps the newer macro, and a deleted macro stays deleted', () => {
    const a = freshStudio();
    const b = freshStudio();
    a.macros = { m1: { name: 'Old', n: [60], o: 0, t: 1 } };
    b.macros = { m1: { name: 'New', n: [62], o: 0, t: 2 }, m2: { name: 'Gone', n: [64], o: 1, t: 1 } };
    a.gone = { m2: 1 };
    expect(Object.values(mergeStudio(a, b).macros).map((m) => m.name)).toEqual(['New']);
    expect(Object.values(mergeStudio(b, a).macros).map((m) => m.name)).toEqual(['New']);
  });
  it('takes in the old app’s saved data and drops junk', () => {
    const s = cleanStudio({ done: { staff: 1, bad: 'x' }, stats: { chords: { maj: [1, 2], z: 'q' } }, macros: { m1: { name: 'A', n: [60, 'x'], o: 0 }, m2: null }, rev: { k: { b: 1, due: 5, t: 6 }, j: {} }, prefs: { ear: { drill: 'chords', level: { chords: 2 }, dir: 'down' } } });
    expect(s.done).toEqual({ staff: 1 });
    expect(s.stats).toEqual({ chords: { maj: [1, 2] } });
    expect(s.macros).toEqual({ m1: { name: 'A', n: [60], o: 0, t: 0 } });
    expect(Object.keys(s.rev)).toEqual(['k']);
    expect(s.ear).toEqual({ drill: 'chords', level: { chords: 2 }, dir: 'down' });
    expect(cleanStudio('nonsense')).toEqual(freshStudio());
  });
  it('counts answers and days in a row', () => {
    const s = freshStudio();
    tally(s, 'chords', 'maj', true);
    tally(s, 'chords', 'maj', false);
    expect(s.stats.chords.maj).toEqual([1, 2]);
    const now = new Date(2026, 11, 25, 9);
    expect(streak({ '2026-12-25': 1, '2026-12-24': 3, '2026-12-22': 1 }, now)).toBe(2);
    expect(streak({ '2026-12-24': 3 }, now)).toBe(1);
    expect(streak({}, now)).toBe(0);
  });
});
