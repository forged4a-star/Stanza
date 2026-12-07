import { describe, expect, it } from 'vitest';
import { effectsFor } from './intensity';
import { layoutLine, LOOKS, wordState } from './looks';
import { LOOK_IDS } from './types';

const base = { start: 1, end: 1.6, lineStart: 1, lineEnd: 3, entrance: 'pop' as const, fx: effectsFor(20), look: LOOKS.bold, wordIndex: 0 };

describe('wordState', () => {
  it('word hidden before its start and after its line has gone', () => {
    expect(wordState({ ...base, t: 0.99 })).toBeNull();
    expect(wordState({ ...base, t: 3.3 })).toBeNull();
    expect(wordState({ ...base, t: 3.1 })).not.toBeNull();
  });
  it('pop overshoots then settles', () => {
    expect(wordState({ ...base, t: 1.09 })!.scale).toBeGreaterThan(1);
    expect(wordState({ ...base, t: 1.3 })!.scale).toBeCloseTo(1, 6);
    expect(wordState({ ...base, t: 1.01 })!.scale).toBeLessThan(1);
  });
  it('slide comes up from below; fade and type fade in', () => {
    expect(wordState({ ...base, entrance: 'slide', t: 1.02 })!.dy).toBeGreaterThan(10);
    expect(wordState({ ...base, entrance: 'slide', t: 1.3 })!.dy).toBeCloseTo(0, 6);
    expect(wordState({ ...base, entrance: 'fade', t: 1.05 })!.alpha).toBeLessThan(1);
    expect(wordState({ ...base, entrance: 'fade', t: 1.3 })!.alpha).toBe(1);
    expect(wordState({ ...base, entrance: 'bounce', t: 1.02 })!.dy).toBeLessThan(0);
  });
  it('grow accent peaks while sung and is gone after', () => {
    const during = wordState({ ...base, accent: 'grow', t: 1.3 })!.scale;
    expect(during).toBeGreaterThan(1.2);
    expect(during).toBeLessThanOrEqual(1.35 + 1e-9);
    expect(wordState({ ...base, accent: 'grow', t: 2 })!.scale).toBeCloseTo(1, 6);
  });
  it('shake wobbles, glow glows, flash takes the accent colour', () => {
    const rots = [1.25, 1.29, 1.33].map((t) => wordState({ ...base, accent: 'shake', t })!.rot);
    expect(Math.max(...rots.map(Math.abs))).toBeGreaterThan(0.5);
    expect(Math.max(...rots.map(Math.abs))).toBeLessThanOrEqual(4);
    expect(wordState({ ...base, accent: 'glow', t: 1.3 })!.glow).toBe(1);
    expect(wordState({ ...base, accent: 'flash', t: 1.3 })!.colour).toBe(LOOKS.bold.accentColour);
    expect(wordState({ ...base, t: 1.3 })!.colour).toBe(LOOKS.bold.colour);
  });
  it('max band makes text bigger and heaviest', () => {
    const s = wordState({ ...base, fx: effectsFor(90), t: 1.5 })!;
    expect(s.scale).toBeCloseTo(1.25, 6);
    expect(s.weight).toBe(3);
  });
});

describe('looks', () => {
  it('there are five, each with its own font', () => {
    expect(Object.keys(LOOKS).sort()).toEqual([...LOOK_IDS].sort());
    expect(new Set(LOOK_IDS.map((id) => LOOKS[id].font)).size).toBe(5);
    expect(LOOKS.bold.font).toBe('Inter');
    expect(LOOKS.bold.y).toBe(0.62);
  });
});

describe('layoutLine', () => {
  const measure = (w: string, size: number) => w.length * size * 0.55;
  it('layout centres a short line', () => {
    const p = layoutLine(['and', 'I', 'fall'], measure, LOOKS.bold);
    expect(new Set(p.map((x) => x.row))).toEqual(new Set([0]));
    const left = p[0].x;
    const right = p[2].x + p[2].width;
    expect(Math.abs(left - (1080 - right))).toBeLessThan(1);
    expect(p[0].y).toBeCloseTo(0.62 * 1920, 0);
  });
  it('long line wraps into two rows inside the margins', () => {
    const words = 'we keep driving through the night until the morning comes'.split(' ');
    const p = layoutLine(words, measure, LOOKS.bold);
    expect(Math.max(...p.map((x) => x.row))).toBeGreaterThanOrEqual(1);
    for (const x of p) {
      expect(x.x).toBeGreaterThanOrEqual(80 - 1e-6);
      expect(x.x + x.width).toBeLessThanOrEqual(1000 + 1e-6);
    }
    const rows = [...new Set(p.map((x) => x.y))];
    expect(rows[1] - rows[0]).toBeCloseTo(1.25 * LOOKS.bold.size, 0);
  });
  it('long word shrinks to fit', () => {
    const p = layoutLine(['supercalifragilisticexpialidocious'], measure, LOOKS.big);
    expect(p[0].x).toBeGreaterThanOrEqual(80 - 1e-6);
    expect(p[0].x + p[0].width).toBeLessThanOrEqual(1000 + 1e-6);
    expect(p[0].size).toBeLessThan(LOOKS.big.size);
    expect(p[0].size).toBeGreaterThanOrEqual(LOOKS.big.size * 0.6 - 1e-6);
  });
});

import { reflow } from './looks';
describe('reflow', () => {
  const measure = (w: string, size: number) => w.length * size * 0.55;
  it('a growing word pushes its neighbours aside instead of covering them', () => {
    const placed = layoutLine(['see', 'me', 'now'], measure, LOOKS.bold);
    const dx = reflow(placed, [1, 1.7, 1]);
    const left = (i: number, s: number) => placed[i].x + dx[i] + (placed[i].width * (1 - s)) / 2;
    const right = (i: number, s: number) => placed[i].x + dx[i] + (placed[i].width * (1 + s)) / 2;
    expect(right(0, 1)).toBeLessThanOrEqual(left(1, 1.7) + 1e-6);
    expect(right(1, 1.7)).toBeLessThanOrEqual(left(2, 1) + 1e-6);
  });
  it('keeps the row centred', () => {
    const placed = layoutLine(['see', 'me', 'now'], measure, LOOKS.bold);
    const dx = reflow(placed, [1.3, 1.3, 1.3]);
    const l = placed[0].x + dx[0] + (placed[0].width * (1 - 1.3)) / 2;
    const r = placed[2].x + dx[2] + (placed[2].width * (1 + 1.3)) / 2;
    expect(Math.abs(l - (1080 - r))).toBeLessThan(1);
  });
  it('changes nothing at normal size', () => {
    const placed = layoutLine(['and', 'I', 'fall'], measure, LOOKS.bold);
    expect(reflow(placed, [1, 1, 1]).every((d) => Math.abs(d) < 1e-9)).toBe(true);
  });
  it('rows are reflowed separately', () => {
    const words = 'we keep driving through the night until the morning comes'.split(' ');
    const placed = layoutLine(words, measure, LOOKS.bold);
    const dx = reflow(placed, words.map((_, i) => (i === 0 ? 1.5 : 1)));
    const row1 = placed.map((p, i) => (p.row === 1 ? dx[i] : 0));
    expect(row1.every((d) => Math.abs(d) < 1e-9)).toBe(true);
  });
});
