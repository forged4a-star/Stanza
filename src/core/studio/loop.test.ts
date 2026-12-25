import { describe, expect, it } from 'vitest';
import { cleanGrid, clearGrid, eventsToMelody, freshGrid, GRID_PRESETS, gridToMelody, rowMidi, setCell, surprise } from './loop';

describe('the loop grid', () => {
  it('starts as First steps: scale steps on the eighths', () => {
    const g = freshGrid();
    expect(g.g[0]).toBe('x...............');
    expect(g.g[2]).toBe('..x...x.....x...');
    expect(g.d).toHaveLength(3);
    expect(g.bpm).toBe(96);
  });
  it('rows climb the scale and carry on into the next octave', () => {
    expect([0, 1, 2, 7].map((r) => rowMidi(r, 0, 'major'))).toEqual([60, 62, 64, 72]);
    expect([0, 5].map((r) => rowMidi(r, 0, 'majpent'))).toEqual([60, 72]);
    expect(rowMidi(0, 9, 'minor')).toBe(57);
  });
  it('setting a cell leaves the old grid alone, so undo is just the grid before', () => {
    const g = clearGrid(freshGrid());
    const h = setCell(g, 'g', 2, 5, true);
    expect(h.g[2][5]).toBe('x');
    expect(g.g[2][5]).toBe('.');
    expect(setCell(h, 'g', 2, 5, false).g).toEqual(g.g);
    expect(setCell(h, 'd', 1, 15, true).d[1]).toBe('...............x');
  });
  it('a grid becomes a melody: one eighth is two steps, the top note wins, repeats stay separate', () => {
    let g = clearGrid(freshGrid());
    for (const [r, i] of [[0, 0], [4, 0], [2, 4], [2, 5]]) g = setCell(g, 'g', r, i, true);
    expect(gridToMelody(g, 0, 'major')).toEqual([
      { pitch: 67, start: 0, length: 2 },
      { pitch: 64, start: 8, length: 2 },
      { pitch: 64, start: 10, length: 2 },
    ]);
  });
  it('surprise always gives something playable, for any random numbers', () => {
    for (const v of [0, 0.2, 0.5, 0.9, 0.9999]) {
      const s = surprise(freshGrid(), 5, () => v);
      expect(s.g).toHaveLength(8);
      for (const r of [...s.g, ...s.d]) expect(r).toMatch(/^[x.]{16}$/);
    }
  });
  it('all presets are whole grids', () => {
    expect(GRID_PRESETS).toHaveLength(6);
    for (const p of GRID_PRESETS) expect(freshGrid(p).g.join('')).toMatch(/^[x.]{128}$/);
  });
  it('a broken saved grid becomes a good one', () => {
    for (const bad of [null, 3, {}, { g: ['x'], d: [], bpm: 'fast' }, { g: Array(8).fill('zzzz'), d: Array(3).fill(1) }]) expect(cleanGrid(bad)).toEqual(freshGrid());
    const mine = setCell(freshGrid(), 'g', 7, 7, true);
    expect(cleanGrid(JSON.parse(JSON.stringify(mine)))).toEqual(mine);
    expect(cleanGrid({ ...mine, bpm: 9000 }).bpm).toBe(220);
  });
});

describe('what you played, as a melody', () => {
  const step = 60 / 120 / 4;
  it('starts at the first note, snaps to steps and keeps lengths', () => {
    expect(eventsToMelody([{ t: 3, m: 60, dur: 0.5 }, { t: 3.52, m: 62, dur: 0.24 }, { t: 4.0, m: 64, dur: 1 }], step)).toEqual([
      { pitch: 60, start: 0, length: 4 },
      { pitch: 62, start: 4, length: 2 },
      { pitch: 64, start: 8, length: 8 },
    ]);
  });
  it('one note at a time: the top of a chord, and a note ends when the next begins', () => {
    expect(eventsToMelody([{ t: 0, m: 60, dur: 2 }, { t: 0.01, m: 67, dur: 2 }, { t: 0.5, m: 65, dur: 0.01 }], step)).toEqual([
      { pitch: 67, start: 0, length: 4 },
      { pitch: 65, start: 4, length: 1 },
    ]);
    expect(eventsToMelody([], step)).toEqual([]);
  });
});
