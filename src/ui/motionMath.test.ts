import { describe, expect, it } from 'vitest';
import { RISE_MS, riseDelay, stageFor, sunkScale, veilFor } from './motionMath';

describe('sunkScale', () => {
  it('sinks by the same few pixels whatever the size', () => {
    expect(200 * (1 - sunkScale(200))).toBeCloseTo(5);
    expect(800 * (1 - sunkScale(800))).toBeCloseTo(5);
  });
  it('keeps small and unmeasured things in shape', () => {
    expect(sunkScale(20)).toBe(0.92);
    expect(sunkScale(0)).toBe(0.97);
  });
});

describe('riseDelay', () => {
  it('goes in order and never keeps a long page waiting', () => {
    expect(riseDelay(1)).toBeGreaterThan(riseDelay(0));
    expect(riseDelay(400)).toBe(riseDelay(7));
    expect(riseDelay(400) + RISE_MS).toBeLessThanOrEqual(600);
    expect(riseDelay(-3)).toBe(0);
  });
});

describe('veilFor', () => {
  it('shows the wallpaper in full on the opening and a world, and quiets it where you work', () => {
    expect(veilFor('/worlds')).toBe(0);
    expect(veilFor('/world/abc')).toBe(0);
    expect(veilFor('/world/abc/cast')).toBeGreaterThan(0.5);
    expect(veilFor('/song/x')).toBeGreaterThan(veilFor('/learn'));
  });
});

describe('stageFor', () => {
  const at = (stage: Parameters<typeof stageFor>[1], still = false) => stageFor('/song/x', stage, still)!;
  it('brings the world in, steps it back to write, and nearer to sing', () => {
    expect(at('arrive').veil).toBeLessThan(at('sing').veil);
    expect(at('sing').veil).toBeLessThan(at('rest').veil);
    expect(at('rest').veil).toBeLessThan(at('write').veil);
    expect(at('write').alive).toBe(false);
    expect(at('rest').alive).toBe(true);
  });
  it('stays the same throughout with reduced motion', () => {
    for (const s of ['arrive', 'sing', 'write'] as const) expect(at(s, true).veil).toBe(at('rest').veil);
  });
  it('is only for the quiet pages', () => {
    expect(stageFor('/library', 'rest', false)).toBeNull();
    expect(stageFor('/world/x', 'rest', false)).toBeNull();
    expect(stageFor('/drafts', 'write', false)?.veil).toBe(at('rest').veil);
  });
});
