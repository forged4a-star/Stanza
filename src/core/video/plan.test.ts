import { describe, expect, it } from 'vitest';
import type { VideoLine } from './lyrics';
import { buildPlan, planForNative, type RenderPlan } from './plan';
import { newProject, type VideoProject } from './types';

const lines: VideoLine[] = [
  { lineId: 'l1', sectionId: 's', text: 'and I fall', words: [{ text: 'and', syllables: 1 }, { text: 'I', syllables: 1 }, { text: 'fall', syllables: 1 }] },
  { lineId: 'l2', sectionId: 's', text: 'back again', words: [{ text: 'back', syllables: 1 }, { text: 'again', syllables: 2 }] },
];
function project(over: Partial<VideoProject> = {}): VideoProject {
  const p = newProject('s', 't', 1);
  p.seed = 3;
  p.sound = { kind: 'take', recordingId: 'r', file: 'f.m4a', start: 2, end: 12 };
  p.lines = [{ lineId: 'l1', text: 'and I fall', intensity: 20 }, { lineId: 'l2', text: 'back again', intensity: 20 }];
  p.timings = [
    { lineId: 'l1', word: 0, start: 1.0, end: 1.4 },
    { lineId: 'l1', word: 1, start: 1.4, end: 1.8 },
    { lineId: 'l1', word: 2, start: 1.8, end: 3.0 },
    { lineId: 'l2', word: 0, start: 5.0, end: 5.5 },
    { lineId: 'l2', word: 1, start: 5.5, end: 7.0 },
  ];
  p.clips = [
    { id: 'a', kind: 'video', file: 'a', duration: 30 },
    { id: 'b', kind: 'video', file: 'b', duration: 30 },
  ];
  return { ...p, ...over };
}
const plan = (p: VideoProject) => buildPlan(p, lines) as RenderPlan;
const wordIn = (pl: RenderPlan, frame: number, line: number, word: number) => pl.frames[frame].words.find((w) => w.line === line && w.word === word);

describe('buildPlan', () => {
  it('one frame per 1/30 s, 1080 by 1920', () => {
    const pl = plan(project());
    expect(pl.frames).toHaveLength(300);
    expect([pl.width, pl.height, pl.fps, pl.duration]).toEqual([1080, 1920, 30, 10]);
  });
  it('refuses more than 90 seconds, no sound, or nothing timed', () => {
    expect(buildPlan(project({ sound: { kind: 'file', file: 'x', start: 0, end: 91 } }), lines)).toEqual({ error: 'too-long' });
    expect(buildPlan(project({ sound: null }), lines)).toEqual({ error: 'no-sound' });
    expect(buildPlan(project({ timings: [] }), lines)).toEqual({ error: 'nothing-timed' });
  });
  it('words appear on their frames', () => {
    const pl = plan(project());
    expect(wordIn(pl, 29, 0, 0)).toBeUndefined();
    expect(wordIn(pl, 31, 0, 0)).toBeDefined();
    expect(pl.lines.map((l) => l.words)).toEqual([['and', 'I', 'fall'], ['back', 'again']]);
  });
  it('no clips falls back to solid background', () => {
    const pl = plan(project({ clips: [] }));
    expect(pl.solid).toBe('#111111');
    expect(pl.frames.every((f) => f.clip === null)).toBe(true);
  });
  it('green and black overlays have no clips; transparent too', () => {
    for (const [bg, solid] of [['green', '#00FF00'], ['black', '#000000'], ['transparent', 'transparent']] as const) {
      const pl = plan(project({ background: bg }));
      expect(pl.solid).toBe(solid);
      expect(pl.frames.every((f) => f.clip === null)).toBe(true);
      expect(wordIn(pl, 40, 0, 0)).toBeDefined();
    }
  });
  it('carries the cut list for the phone exporter, matching the frames', () => {
    const pl = plan(project());
    expect(pl.cuts.length).toBeGreaterThan(0);
    expect(pl.cuts[0].start).toBe(0);
    expect(pl.cuts[pl.cuts.length - 1].end).toBeCloseTo(10, 6);
    const c = pl.cuts[1];
    expect(pl.frames[Math.ceil(c.start * 30) + 1].clip!.index).toBe(c.clip);
    expect(plan(project({ background: 'green' })).cuts).toEqual([]);
  });
  it('clip frames point inside their clip', () => {
    const pl = plan(project());
    const f = pl.frames[100];
    expect(f.clip).not.toBeNull();
    expect(f.clip!.sourceTime).toBeGreaterThanOrEqual(0);
    expect(f.clip!.sourceTime).toBeLessThanOrEqual(30);
  });
  it('shift changes the look from its time', () => {
    const pl = plan(project({ shifts: [{ at: 4, look: 'big' }] }));
    expect(pl.lines.map((l) => l.look)).toEqual(['bold', 'big']);
  });
  it('flash peaks on a max accented word, and the screen shakes', () => {
    const p = project();
    p.lines[1].intensity = 90;
    p.words = [{ lineId: 'l2', word: 1, accent: 'grow' }];
    const pl = plan(p);
    expect(pl.frames[165].flash).toBeGreaterThan(0.8); // 5.5 s
    expect(pl.frames[100].flash).toBe(0);
    const moved = pl.frames.slice(166, 175).some((f) => f.clip && (Math.abs(f.clip.tx) > 1 || Math.abs(f.clip.ty) > 1));
    expect(moved).toBe(true);
  });
  it('mid band punches the zoom on an accented word', () => {
    const p = project();
    p.lines[0].intensity = 50;
    p.words = [{ lineId: 'l1', word: 2, accent: 'grow' }];
    const pl = plan(p);
    expect(pl.frames[55].clip!.zoom).toBeGreaterThan(1.03); // just after 1.8 s
  });
  it('low band crossfades between clips', () => {
    const pl = plan(project());
    const faded = pl.frames.filter((f) => f.clip?.fadeFrom);
    expect(faded.length).toBeGreaterThan(0);
    expect(faded.every((f) => f.clip!.fadeFrom!.amount > 0 && f.clip!.fadeFrom!.amount <= 1)).toBe(true);
  });
  it('alone accent dims the rest of the line while sung', () => {
    const p = project();
    p.words = [{ lineId: 'l1', word: 2, accent: 'alone' }];
    const pl = plan(p);
    expect(wordIn(pl, 70, 0, 0)!.alpha).toBeLessThan(0.2); // 2.33 s, "fall" is sung
    expect(wordIn(pl, 70, 0, 2)!.alpha).toBe(1);
  });
  it('untimed lines are left out', () => {
    const p = project();
    p.lines[1].untimed = true;
    p.timings = p.timings.filter((t) => t.lineId !== 'l2');
    expect(plan(p).lines.map((l) => l.lineId)).toEqual(['l1']);
  });
});

describe('planForNative', () => {
  it('round-trips through JSON with the same frame count and 3-decimal numbers', () => {
    const pl = plan(project());
    const json = planForNative(pl);
    const back = JSON.parse(json) as RenderPlan;
    expect(back.frames).toHaveLength(pl.frames.length);
    expect(json).not.toMatch(/\d\.\d{4,}/);
  });
});
