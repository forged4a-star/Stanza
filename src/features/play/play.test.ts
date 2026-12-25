import { describe, expect, it } from 'vitest';
import { cleanPiano, PIANO_DEFAULTS } from '../../core/studio/pianoPrefs';
import { PROGRESSIONS, realiseProgression } from '../../core/music/suggest';
import { parseChord, parseKey } from '../../core/music/theory';
import { plainSymbol, T } from '../../core/studio/theory';
import { playKey } from './key';
import { romanToken } from './tokens';

describe('ready-made progressions on the pads', () => {
  it('are the same chords the song screen gives, in any key', () => {
    for (const p of PROGRESSIONS)
      for (const root of [0, 3, 6, 10]) {
        const key = playKey({ ...PIANO_DEFAULTS, root, scale: p.mode });
        const song = realiseProgression(p, parseKey(key.plain)!).map((c) => parseChord(c)!);
        const pads = p.roman.map((r) => parseChord(plainSymbol(T.tokChord(key.root, romanToken(r, p.mode)).sym))!);
        expect(pads.map((c) => [c.root, c.quality.suffix]), `${p.name} in ${key.plain}`).toEqual(song.map((c) => [c.root, c.quality.suffix]));
      }
  });
});

describe('piano settings', () => {
  it('survive anything that was saved', () => {
    for (const bad of [null, 5, 'x', [], { root: 99, scale: 'zz', labels: 3, chords: { c: ['9:maj', 7, 'b3:nope'], bpm: 'x', len: 3 }, grid: 4 }]) expect(cleanPiano(bad)).toEqual(PIANO_DEFAULTS);
    const mine = { ...PIANO_DEFAULTS, root: 7, scale: 'dorian', hold: true, chords: { ...PIANO_DEFAULTS.chords, c: ['1:min', 'b7:maj'], len: 16 as const } };
    expect(cleanPiano(JSON.parse(JSON.stringify(mine)))).toEqual(mine);
  });
});
