import { describe, expect, it } from 'vitest';
import type { SongDoc } from '../model';
import { arrange } from '../band/arrange';
import { defaultBand } from '../band/settings';
import { chordSheetText } from '../export/chordSheet';
import { readMidiNotes, toChordPro, toMidi, toPlainText, lyricSheetHtml } from '../export/formats';
import { importLyrics } from '../lyrics/importText';
import { songOverview } from './overview';
import { sectionSteps, unroll } from './repeats';
import { songSeconds } from '../../features/chords/stage';

const doc = (repeats: number): SongDoc =>
  ({
    song: { id: 's', title: 'T', folderId: null, status: 'draft', pinned: false, tags: [], key: 'C', bpm: 120, timeSig: [4, 4], capo: 0, createdAt: 0, updatedAt: 0, openedAt: 0, deletedAt: null },
    sections: [
      { id: 'v', songId: 's', kind: 'verse', label: '', sort: 0, collapsed: false, feeling: '', intensity: null, repeats, bars: [{ chords: ['C'] }, { chords: ['F'] }], melody: [{ id: 'n', pitch: 60, start: 0, length: 4 }], lines: [{ id: 'l', sectionId: 'v', sort: 0, text: 'la', locked: false, alts: [], chords: [] }] },
      { id: 'c', songId: 's', kind: 'chorus', label: '', sort: 1, collapsed: false, feeling: '', intensity: null, bars: [{ chords: ['G'] }], melody: [], lines: [] },
    ],
  }) as SongDoc;

describe('a part played more than once', () => {
  it('is the same length in the player, the band, MIDI, the overview and the stage', () => {
    // 2 bars × 3, then 1: 7 bars of 2 seconds
    const d = doc(3);
    expect(unroll(d).sections.map((s) => s.bars.length)).toEqual([6, 1]);
    expect(sectionSteps(unroll(d).sections[0], [4, 4])).toBe(96);
    expect(arrange(d, defaultBand(d)).length).toBe(14);
    expect(arrange(d, defaultBand(d)).parts.map((p) => p.sectionId)).toEqual(['v', 'c']);
    expect(songOverview(d).spans.map((s) => s.bars)).toEqual([6, 1]);
    expect(songSeconds(d)).toBe(14);
    const notes = readMidiNotes(toMidi(d));
    const once = readMidiNotes(toMidi(doc(1)));
    expect(notes.tracks[1].length).toBe(/* C F, three times, and G */ (once.tracks[1].length * 7) / 3);
    expect(notes.tracks[2].length).toBe(3);
  });
  it('repeats the melody at the right place, even one longer than its chords', () => {
    expect(unroll(doc(2)).sections[0].melody.map((n) => n.start)).toEqual([0, 32]);
    const long = doc(2);
    long.sections[0].melody[0].length = 40;
    expect(unroll(long).sections[0].melody.map((n) => n.start)).toEqual([0, 48]);
    expect(unroll(long).sections[0].bars.map((b) => b.chords[0])).toEqual(['C', 'F', undefined, 'C', 'F', undefined]);
  });
  it('a song without repeats is left exactly as it is', () => {
    const d = doc(1);
    expect(unroll(d)).toBe(d);
  });
  it('is written on every sheet, and read back when pasted', () => {
    const d = doc(2);
    for (const t of [toPlainText(d), chordSheetText(d)]) {
      expect(t).toContain('[Verse] (x2)\n');
      expect(t).toContain('[Chorus]\n');
      expect(importLyrics(t).sections.find((s) => s.why === 'header')).toMatchObject({ kind: 'verse', repeats: 2 });
    }
    expect(toChordPro(d)).toContain('{start_of_verse: Verse x2}');
    expect(lyricSheetHtml(d)).toContain('Verse ×2');
  });
});
