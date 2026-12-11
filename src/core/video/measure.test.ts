import { describe, expect, it } from 'vitest';
import { estimateWidth, fontFor } from './measure';
import { LOOKS } from './looks';

describe('estimateWidth', () => {
  it('monospace is the same for every letter', () => {
    expect(estimateWidth('iiii', 100, 'JetBrainsMono')).toBeCloseTo(estimateWidth('mmmm', 100, 'JetBrainsMono'), 6);
    expect(estimateWidth('abcd', 100, 'JetBrainsMono')).toBeCloseTo(240, 6);
  });
  it('narrow letters are narrower than wide ones, and it scales with size', () => {
    expect(estimateWidth('ill', 72, 'Inter')).toBeLessThan(estimateWidth('mmm', 72, 'Inter'));
    expect(estimateWidth('fall', 144, 'Inter')).toBeCloseTo(2 * estimateWidth('fall', 72, 'Inter'), 6);
  });
  it('bold is a little wider', () => {
    expect(estimateWidth('fall', 72, 'Inter', true)).toBeGreaterThan(estimateWidth('fall', 72, 'Inter'));
  });
});

describe('fontFor', () => {
  it('maps a look and weight to the bundled family names', () => {
    expect(fontFor(LOOKS.bold, 1)).toBe('Inter_400Regular');
    expect(fontFor(LOOKS.bold, 3)).toBe('Inter_600SemiBold');
    expect(fontFor(LOOKS.hand, 2)).toBe('Caveat_700Bold');
    expect(fontFor(LOOKS.mono, 1)).toBe('JetBrainsMono_400Regular');
  });
});
