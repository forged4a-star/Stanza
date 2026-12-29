import { describe, expect, it } from 'vitest';
import { streak } from '../studio/progress';
import { activeDays } from './active';

describe('one streak for writing and practice', () => {
  const now = new Date(2026, 11, 25, 12);
  it('a day of either counts, and both on one day count once', () => {
    const log = { '2026-12-25': { ms: 90_000, written: 1 }, '2026-12-23': { ms: 61_000, written: 0 }, '2026-12-22': { ms: 5_000, written: 1 } };
    const days = { '2026-12-24': 3, '2026-12-25': 1, '2026-12-21': 10 };
    expect(streak(activeDays(log, days), now)).toBe(3);
  });
  it('a few seconds of writing is not a day', () => {
    expect(streak(activeDays({ '2026-12-25': { ms: 5_000, written: 1 } }, {}), now)).toBe(0);
  });
});
