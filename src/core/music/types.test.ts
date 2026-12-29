import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chordNotes } from '../audio/patterns';
import { T, plainSymbol } from '../studio/theory';
import { PROGRESSIONS } from './suggest';
import { parseChord } from './theory';

describe('one set of chord types and progressions', () => {
  const src = readFileSync('src/features/chords/ChordPicker.tsx', 'utf8');
  const offered: string[] = [...(/QUALITIES = \[(.*?)\];/.exec(src)![1].matchAll(/'([^']*)'/g))].map((m) => m[1]);
  it('the picker offers every type the chord app had, and each one parses and plays', () => {
    for (const c of T.CHORDS) expect(offered, c.name).toContain(plainSymbol(c.sym));
    expect(new Set(offered).size).toBe(offered.length);
    for (const q of offered) {
      expect(parseChord(`Eb${q}`)?.quality.suffix, q).toBe(q);
      expect(chordNotes(`Eb${q}`, 'piano').length, q).toBeGreaterThan(1);
    }
  });
  it('lists each progression once', () => {
    const k = PROGRESSIONS.map((p) => p.mode + p.roman.join(' '));
    expect(new Set(k).size).toBe(k.length);
  });
});
