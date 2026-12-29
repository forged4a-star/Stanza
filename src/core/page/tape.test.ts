import { describe, expect, it } from 'vitest';
import type { Recording, SongDoc } from '../model';
import { barsOf, enterAt, joinClips, levelsOf, lineAtMs, packLevels, phrases, runsOf, splitClip, tapeOf } from './tape';

const sing = (...parts: [number, number][]) => parts.flatMap(([v, tenths]) => Array.from({ length: tenths }, (_, i) => v + (i % 3)));
const rec = (id: string, at: number, o: Partial<Recording> = {}) => ({ id, songId: 's', sectionId: null, lineId: null, durationMs: 4000, createdAt: at, ...o }) as Recording;
const doc = (...parts: string[][]) => ({ sections: parts.map((lines, i) => ({ id: 'p' + i, lines: lines.map((id) => ({ id, text: '' })) })) }) as unknown as SongDoc;
const clip = (recordingId: string, from: number, to: number) => ({ recordingId, from, to });

describe('finding phrases', () => {
  it('splits where you breathe, not inside a phrase', () => {
    const l = sing([5, 5], [70, 25], [8, 3], [65, 10], [5, 10], [75, 30], [6, 8]);
    const p = phrases(l, l.length * 100);
    expect(p).toHaveLength(2);
    expect(p[0].from).toBeGreaterThanOrEqual(200);
    expect(p[0].to).toBeLessThanOrEqual(p[1].from + 300);
    expect(p[1].to).toBeLessThanOrEqual(l.length * 100);
  });
  it('keeps a take whole when the guitar never stops, when it is silent, or nearly empty', () => {
    for (const l of [sing([60, 40], [50, 8], [62, 40]), sing([3, 40]), [50, 5], []]) expect(phrases(l, 9000)).toEqual([{ from: 0, to: 9000 }]);
  });
  it('does not give a cough its own line', () => {
    expect(phrases(sing([5, 10], [70, 3], [5, 10], [70, 30], [5, 10]), 6300)).toHaveLength(1);
  });
});

describe('loudness', () => {
  it('reads the same from the sound as from the microphone meter', () => {
    const s = Float32Array.from({ length: 8000 }, (_, i) => (i < 4000 ? 0.5 * Math.sin(i / 3) : 0));
    const l = levelsOf(s, 8000);
    expect(l).toHaveLength(10);
    expect(l[1]).toBeGreaterThan(75);
    expect(l[8]).toBe(0);
  });
  it('keeps ten readings a second, and the peaks', () => {
    const raw = Array.from({ length: 125 }, (_, i) => (i === 60 ? 1 : 0.2));
    const l = packLevels(raw, 10000);
    expect(l).toHaveLength(100);
    expect(Math.max(...l)).toBe(100);
    expect(packLevels([], 5000)).toEqual([]);
  });
  it('draws a stretch as bars, even before the loudness is known', () => {
    expect(barsOf([0, 0, 100, 100], 4000, { from: 2000, to: 4000 }, 3)).toEqual([1, 1, 1]);
    expect(barsOf(undefined, 4000, { from: 0, to: 4000 }, 3)).toEqual([0.2, 0.2, 0.2]);
  });
});

describe('which line shows which take', () => {
  const d = doc(['a', 'b'], ['c', 'd']);
  it('old takes show without being touched', () => {
    const t = tapeOf(d, [rec('whole', 9), rec('part', 1, { sectionId: 'p1' }), rec('part2', 2, { sectionId: 'p1' }), rec('line', 1, { sectionId: 'p0', lineId: 'b' })], {});
    expect(t).toEqual({ b: clip('line', 0, 4000), c: clip('part2', 0, 4000) });
  });
  it('what you laid down wins; taken off stays off; a deleted take shows nothing', () => {
    const recs = [rec('x', 1, { sectionId: 'p0', lineId: 'a' }), rec('part', 1, { sectionId: 'p1' })];
    const t = tapeOf(d, recs, { a: clip('', 0, 0), b: clip('x', 100, 900), c: clip('', 0, 0), d: clip('gone', 0, 5) });
    expect(t).toEqual({ b: clip('x', 100, 900) });
  });
  it('a take whose line was cut does not jump to another line', () => {
    expect(tapeOf(d, [rec('x', 1, { sectionId: 'p0', lineId: 'cut' })], {})).toEqual({});
  });
});

describe('splitting, joining, playing through', () => {
  const c = clip('x', 1000, 5000);
  it('splits and joins back to the same thing', () => {
    const [a, b] = splitClip(c, 2500)!;
    expect([a.to, b.from]).toEqual([2500, 2500]);
    expect(joinClips(a, b)).toEqual(c);
    expect(splitClip(c, 1100)).toBeNull();
    expect(splitClip(c, 4900)).toBeNull();
  });
  it('does not join strangers', () => {
    expect(joinClips(c, clip('y', 5000, 6000))).toBeNull();
    expect(joinClips(c, clip('x', 9000, 9500))).toBeNull();
    expect(joinClips(clip('x', 5000, 6000), c)).toBeNull();
    expect(joinClips(undefined, c)).toBeNull();
  });
  it('plays neighbours without a gap and knows the line', () => {
    const r = runsOf(['a', 'b', 'c', 'd'], { a: clip('x', 0, 2000), b: clip('x', 2200, 4000), d: clip('y', 0, 900) });
    expect(r.map((x) => [x.recordingId, x.from, x.to])).toEqual([['x', 0, 4000], ['y', 0, 900]]);
    expect([0, 2100, 2300, 9999].map((ms) => lineAtMs(r[0], ms))).toEqual(['a', 'a', 'b', 'b']);
  });
});

it('knows an Enter at the end of a line from any other edit', () => {
  expect(enterAt(['one', '', ''], 'one\n\n\n')).toBe(0);
  expect(enterAt(['one', 'two', ''], 'one\ntwo\n\n')).toBe(1);
  expect(enterAt(['one', 'two'], 'one\n\ntwo')).toBe(0);
  expect(enterAt(['one', '', '', ''], 'one\n\n\n\n', 2)).toBe(2);
  expect(enterAt(['one', 'two'], 'on\ne\ntwo')).toBe(-1);
  expect(enterAt(['one'], 'one!')).toBe(-1);
  expect(enterAt(['one', 'two'], 'one')).toBe(-1);
});
