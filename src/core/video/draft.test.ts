import { describe, expect, it } from 'vitest';
import type { AlignResult } from './align';
import { applyDraft, draftAccents, draftIntensity } from './draft';
import { newProject } from './types';

type F = AlignResult['wordFeatures'][number];
const f = (lineId: string, word: number, loudness: number, held: number, pitch: number | null): F => ({ lineId, word, loudness, held, pitch });

describe('draft', () => {
  const quiet = [f('a', 0, 0.2, 0.2, 55), f('a', 1, 0.25, 0.2, 56)];
  const loud = [f('b', 0, 0.8, 0.2, 64), f('b', 1, 0.9, 0.2, 66)];
  it('louder, higher lines draft hotter, inside 15..95', () => {
    const d = draftIntensity([...quiet, ...loud], ['a', 'b']);
    expect(d.b).toBeGreaterThan(d.a);
    expect(d.a).toBeGreaterThanOrEqual(15);
    expect(d.b).toBeLessThanOrEqual(95);
  });
  it('one line alone gets a middle value', () => {
    const d = draftIntensity(quiet, ['a']);
    expect(d.a).toBeGreaterThan(30);
    expect(d.a).toBeLessThan(70);
  });
  it('at most one accent per line; a held note gets grow', () => {
    const feats = [f('a', 0, 0.3, 0.2, 60), f('a', 1, 0.3, 0.9, 62), f('a', 2, 0.3, 0.7, 61)];
    const acc = draftAccents(feats);
    expect(acc).toEqual([{ lineId: 'a', word: 1, accent: 'grow' }]);
  });
  it('a word much louder than its line gets an accent', () => {
    const acc = draftAccents([f('a', 0, 0.2, 0.2, 60), f('a', 1, 0.7, 0.2, 60), f('a', 2, 0.25, 0.2, 60)]);
    expect(acc).toHaveLength(1);
    expect(acc[0].word).toBe(1);
  });
  it('flat lines get no accent', () => {
    expect(draftAccents(quiet)).toEqual([]);
  });
  const result: AlignResult = {
    timings: [],
    lines: [{ lineId: 'a', confidence: 0.9, untimed: false }, { lineId: 'b', confidence: 0.2, untimed: false }],
    wordFeatures: [...quiet, ...loud, f('b', 2, 0.9, 1.0, 66)],
  };
  it('applyDraft with keepEdits keeps a writer intensity and accent', () => {
    const p = newProject('s', 't', 1);
    p.lines = [{ lineId: 'a', text: 'x', intensity: 5 }, { lineId: 'b', text: 'y' }];
    p.words = [{ lineId: 'b', word: 0, accent: 'shake' }];
    const out = applyDraft(p, result, { keepEdits: true });
    expect(out.lines[0].intensity).toBe(5);
    expect(out.lines[1].intensity).toBeGreaterThan(30);
    expect(out.lines[1].confidence).toBe(0.2);
    expect(out.words.filter((w) => w.lineId === 'b')).toEqual([{ lineId: 'b', word: 0, accent: 'shake' }]);
  });
  it('applyDraft without keepEdits replaces them', () => {
    const p = newProject('s', 't', 1);
    p.lines = [{ lineId: 'a', text: 'x', intensity: 5 }, { lineId: 'b', text: 'y' }];
    const out = applyDraft(p, result, { keepEdits: false });
    expect(out.lines[0].intensity).not.toBe(5);
    expect(out.words.some((w) => w.lineId === 'b' && w.accent)).toBe(true);
  });
});
