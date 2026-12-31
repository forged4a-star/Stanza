import { describe, expect, it } from 'vitest';
import { advice, best, follow, Hits, judge, nextSilence, say, type Round, type Stage } from './vanish';

const bpm = 100;
const spb = 0.6;
/** plays every beat, `late` seconds behind (the phone's own delay), and off speed only while it is silent */
function play(silent: number, { late = 0.12, speed = 1, shake = 0.012, every = 1 } = {}) {
  const hits: number[] = [];
  const quiet = 8 * spb;
  for (let b = 0; b < 8 + silent * 4; b += every) {
    const t = b * spb;
    hits.push((t <= quiet ? t : quiet + (t - quiet) / speed) + late + Math.sin(b * 12.9) * shake);
  }
  return hits;
}
const stage = (silent: number, from = 0): Stage[] => [{ from, silent }];
const opts = { bpm, beats: 4 };

describe('the vanishing click', () => {
  it('steady time is held, however late the phone hears it', () => {
    for (const late of [-0.05, 0, 0.12, 0.28]) for (const n of [1, 2, 4, 8, 16]) {
      const r = judge(play(n, { late }), stage(n), 0, opts);
      expect(r.held, `${late} ${n} ${r.drift}`).toBe(true);
      expect(Math.abs(r.drift!)).toBeLessThan(25);
    }
  });
  it('says which way you went and how fast you ended up', () => {
    const rush = judge(play(4, { speed: 1.04 }), stage(4), 0, opts);
    expect(rush.held).toBe(false);
    expect(rush.drift).toBeLessThan(-250);
    expect(rush.bpm).toBeCloseTo(104, 0);
    expect(say(rush, bpm)).toMatch(/early: you sped up from 100 to about 104/);
    const drag = judge(play(8, { speed: 0.97 }), stage(8), 0, opts);
    expect(drag.drift).toBeGreaterThan(400);
    expect(drag.bpm).toBeCloseTo(97, 0);
    // a whole beat and more away by the end is still followed
    const far = judge(play(16, { speed: 1.05 }), stage(16), 0, opts);
    expect(far.drift).toBeLessThan(-1500);
    expect(far.bpm).toBeCloseTo(105, 0);
  });
  it('a round lost by half a beat does not spoil the next one', () => {
    const first = play(1, { speed: 0.85 });
    const second = play(1).map((t) => t + 12 * spb);
    const stages = [...stage(1), ...stage(1, 12)];
    expect(judge([...first, ...second], stages, 0, opts).held).toBe(false);
    expect(judge([...first, ...second], stages, 1, opts)).toMatchObject({ held: true });
  });
  it('playing eighths, leaving beats out and stray knocks do not confuse it', () => {
    expect(judge(play(4, { every: 0.5 }), stage(4), 0, { ...opts, half: true }).held).toBe(true);
    const some = play(4).filter((_, i) => i % 5 !== 3);
    expect(judge([...some, 7.02, 9.77].sort((a, b) => a - b), stage(4), 0, opts).held).toBe(true);
    expect(follow([0.1, 0.7, 1.02, 1.3], spb).map((x) => x.beat)).toEqual([0, 1, 2]);
  });
  it('silence from the player is not a pass', () => {
    const r = judge(play(4).filter((t) => t < 5), stage(4), 0, opts);
    expect(r).toMatchObject({ drift: null, held: false });
    expect(judge([], stage(1), 0, opts).held).toBe(false);
    expect(advice([r])).toMatch(/louder/);
  });
  it('the silence doubles while you hold it and stops after two misses', () => {
    const r = (silent: number, held: boolean, drift = held ? 5 : -200): Round => ({ silent, held, drift, bpm: 100 });
    expect(nextSilence([])).toBe(1);
    expect(nextSilence([r(1, true)])).toBe(2);
    expect(nextSilence([r(1, true), r(2, false)])).toBe(2);
    expect(nextSilence([r(1, true), r(2, false), r(2, true)])).toBe(4);
    expect(nextSilence([r(1, true), r(2, false), r(2, false)])).toBeNull();
    expect(nextSilence([r(16, true)])).toBeNull();
    expect(best([r(1, true), r(2, true), r(4, false)])).toBe(2);
    expect(advice([r(1, true), r(2, false)])).toMatch(/rush/);
    expect(advice([r(2, false, 300)])).toMatch(/drag/);
    expect(advice([r(16, true)])).toMatch(/better time/);
  });
  it('hears plucks and claps in the microphone, once each, close to when they were', () => {
    const sr = 44100;
    for (const loud of [0.05, 0.6]) {
      const x = new Float32Array(sr * 8);
      const at = Array.from({ length: 12 }, (_, i) => 0.5 + i * 0.6);
      for (const t of at) for (let i = 0; i < sr * 0.55; i++) x[Math.floor(t * sr) + i] += loud * Math.exp(-i / (sr * 0.18)) * (Math.sin((i / sr) * 6.283 * 196) + 0.5 * Math.sin((i / sr) * 6.283 * 588) + (i < 200 ? Math.sin(i * i * 0.37) : 0));
      for (let i = 0; i < x.length; i++) x[i] += Math.sin(i * i * 0.013) * 0.0008;
      const h = new Hits(sr);
      const got: number[] = [];
      for (let i = 0; i < x.length; i += 2048) got.push(...h.push(x.subarray(i, i + 2048)));
      expect(got.length).toBe(at.length);
      got.forEach((t, i) => expect(Math.abs(t - at[i])).toBeLessThan(0.012));
    }
  });
});
