import { describe, expect, it } from 'vitest';
import { bandOf, effectsFor, intensityOf } from './intensity';
import { newProject } from './types';

describe('intensity', () => {
  it('bands split at 30 and 70', () => {
    expect([0, 30, 31, 70, 71, 100].map(bandOf)).toEqual(['low', 'low', 'mid', 'mid', 'max', 'max']);
  });
  it('low band: slow cuts with crossfades and plain text', () => {
    expect(effectsFor(10)).toEqual({ cut: 'slow', crossfade: 0.4, textWeight: 1, textScale: 1, punch: false, shake: 0, flash: false });
  });
  it('mid band: beat cuts and zoom punches', () => {
    expect(effectsFor(50)).toEqual({ cut: 'beat', crossfade: 0, textWeight: 2, textScale: 1.1, punch: true, shake: 0, flash: false });
  });
  it('max band shakes and flashes', () => {
    expect(effectsFor(90)).toEqual({ cut: 'burst', crossfade: 0, textWeight: 3, textScale: 1.25, punch: true, shake: 18, flash: true });
  });
  it('word override wins over line; default intensity is 40', () => {
    const p = newProject('s', 't', 1);
    p.lines = [{ lineId: 'a', text: 'x', intensity: 60 }, { lineId: 'b', text: 'y' }];
    p.words = [{ lineId: 'a', word: 1, intensity: 95 }];
    expect(intensityOf(p, 'a')).toBe(60);
    expect(intensityOf(p, 'a', 0)).toBe(60);
    expect(intensityOf(p, 'a', 1)).toBe(95);
    expect(intensityOf(p, 'b')).toBe(40);
    expect(intensityOf(p, 'zzz', 3)).toBe(40);
  });
});
