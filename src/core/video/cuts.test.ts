import { describe, expect, it } from 'vitest';
import { planCuts, rng, type Cut } from './cuts';
import { newProject, type ClipRef, type VideoProject, type WordTiming } from './types';

const clip = (id: string, kind: 'video' | 'photo' = 'video', duration = 20, extra: Partial<ClipRef> = {}): ClipRef => ({ id, kind, file: id, duration, ...extra });
const t = (lineId: string, word: number, start: number, end: number): WordTiming => ({ lineId, word, start, end });

function project(over: Partial<VideoProject> = {}): VideoProject {
  const p = newProject('s', 't', 1);
  p.seed = 42;
  p.clips = [clip('a'), clip('b'), clip('c')];
  p.lines = [
    { lineId: 'l1', text: 'one two', intensity: 20 },
    { lineId: 'l2', text: 'three four', intensity: 20 },
    { lineId: 'l3', text: 'five six', intensity: 20 },
  ];
  return { ...p, ...over };
}
const timings = [t('l1', 0, 0.5, 1), t('l1', 1, 1, 2.5), t('l2', 0, 3, 3.5), t('l2', 1, 3.5, 5), t('l3', 0, 6, 6.5), t('l3', 1, 6.5, 8)];

function covers(cuts: Cut[], duration: number) {
  expect(cuts[0].start).toBe(0);
  for (let i = 1; i < cuts.length; i++) expect(cuts[i].start).toBeCloseTo(cuts[i - 1].end, 6);
  expect(cuts[cuts.length - 1].end).toBeCloseTo(duration, 6);
}

describe('planCuts', () => {
  it('line mode cuts at line starts', () => {
    const cuts = planCuts(project(), 9, timings);
    expect(cuts.map((c) => c.start)).toEqual([0, 3, 6]);
    covers(cuts, 9);
  });
  it('bars mode cuts every 2 bars at 120 bpm', () => {
    const cuts = planCuts(project({ cutMode: 'bars', bpm: 120, barsPerCut: 2, lines: project().lines.map((l) => ({ ...l, intensity: 50 })) }), 12, timings);
    expect(cuts.map((c) => c.start)).toEqual([0, 4, 8]);
    covers(cuts, 12);
  });
  it('bars mode starts from the first-beat nudge', () => {
    const cuts = planCuts(project({ cutMode: 'bars', bpm: 120, barsPerCut: 1, beatOffset: 0.5, lines: project().lines.map((l) => ({ ...l, intensity: 50 })) }), 5, timings);
    expect(cuts.map((c) => c.start)).toEqual([0, 0.5, 2.5, 4.5]);
  });
  it('max-band word starts a burst of 0.1 s cuts', () => {
    const p = project();
    p.words = [{ lineId: 'l2', word: 1, intensity: 90 }];
    const cuts = planCuts(p, 9, timings);
    const burst = cuts.filter((c) => c.start >= 3.5 - 1e-9 && c.end <= 4.5 + 1e-9);
    expect(burst.length).toBeGreaterThanOrEqual(9);
    for (const c of burst) expect(c.end - c.start).toBeLessThanOrEqual(0.1 + 1e-9);
    covers(cuts, 9);
  });
  it('burst never repeats a clip back to back', () => {
    const p = project();
    p.lines = p.lines.map((l) => ({ ...l, intensity: 95 }));
    const cuts = planCuts(p, 9, timings);
    for (let i = 1; i < cuts.length; i++) expect(cuts[i].clip).not.toBe(cuts[i - 1].clip);
  });
  it('a burst stops at the next word', () => {
    const p = project();
    p.words = [{ lineId: 'l1', word: 0, intensity: 90 }];
    const cuts = planCuts(p, 9, timings);
    const burst = cuts.filter((c) => c.end - c.start <= 0.1 + 1e-9);
    expect(Math.max(...burst.map((c) => c.end))).toBeLessThanOrEqual(1 + 1e-9);
  });
  it('pinned clip takes its line', () => {
    const p = project({ clips: [clip('a'), clip('b'), clip('c', 'video', 20, { pinnedLineId: 'l3' })] });
    const cuts = planCuts(p, 9, timings);
    expect(cuts.find((c) => c.start === 6)!.clip).toBe(2);
  });
  it('photos zoom and start at 0; videos start inside the clip', () => {
    const p = project({ clips: [clip('a', 'photo', 0), clip('b', 'video', 10)] });
    const cuts = planCuts(p, 9, timings);
    const photo = cuts.find((c) => c.clip === 0)!;
    const video = cuts.find((c) => c.clip === 1)!;
    expect(photo.photoZoom).toBe(true);
    expect(photo.sourceStart).toBe(0);
    expect(video.photoZoom).toBe(false);
    expect(video.sourceStart).toBeGreaterThanOrEqual(0);
    expect(video.sourceStart + (video.end - video.start)).toBeLessThanOrEqual(10 + 1e-9);
  });
  it('same seed same cuts; another seed moves the start points', () => {
    expect(planCuts(project(), 9, timings)).toEqual(planCuts(project(), 9, timings));
    const other = planCuts(project({ seed: 7 }), 9, timings);
    expect(other.map((c) => c.sourceStart)).not.toEqual(planCuts(project(), 9, timings).map((c) => c.sourceStart));
  });
  it('cuts skip unavailable clips', () => {
    const cuts = planCuts(project({ clips: [clip('a'), clip('b', 'video', 20, { missing: true }), clip('c')] }), 9, timings);
    expect(cuts.every((c) => c.clip !== 1)).toBe(true);
    covers(cuts, 9);
  });
  it('no clips gives no cuts', () => {
    expect(planCuts(project({ clips: [] }), 9, timings)).toEqual([]);
    expect(planCuts(project({ clips: [clip('a', 'video', 20, { missing: true })] }), 9, timings)).toEqual([]);
  });
  it('low band merges cuts shorter than 1.5 s', () => {
    const quick = [t('l1', 0, 0, 0.5), t('l2', 0, 1, 1.5), t('l3', 0, 2, 4)];
    const cuts = planCuts(project(), 5, quick);
    expect(cuts.map((c) => c.start)).toEqual([0, 2]);
  });
});

describe('rng', () => {
  it('is deterministic and in 0..1', () => {
    const a = rng(5);
    const b = rng(5);
    const xs = Array.from({ length: 20 }, () => a());
    expect(xs).toEqual(Array.from({ length: 20 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });
});
