import { describe, expect, it } from 'vitest';
import { pitchTrack } from '../dsp/pitch';
import { midiToFreq } from '../music/theory';
import { sing } from '../video/testSinger';
import type { Note, SectionWithLines } from '../model';
import { centsOff, describeMiss, keyTargets, melodyTargets, scoreKeyRun, scoreRun, weakest, type Target } from './score';

const SR = 16000;
const tune = [60, 62, 64, 65, 67, 65, 64, 62];
const targets: Target[] = tune.map((m, i) => ({ midi: m, start: 0.5 + i * 0.5, end: 0.5 + (i + 1) * 0.5, line: i < 4 ? 0 : 1, lineId: i < 4 ? 'a' : 'b', syl: i % 4 }));

/** a synthetic singer holding each target note, off by `cents`, starting `late` seconds after the target */
function singer(cents: number | number[], late = 0, octave = 0) {
  const c = (i: number) => (Array.isArray(cents) ? cents[i] : cents);
  const x = sing({ line: [{ syllableStarts: targets.map((t) => t.start + late), syllableLen: 0.48, pitches: targets.map((t, i) => midiToFreq(t.midi + 12 * octave) * 2 ** (c(i) / 1200)) }], total: 5 }, SR);
  return pitchTrack(x, SR);
}

describe('centsOff', () => {
  it('measures cents from a note and forgives octaves', () => {
    expect(centsOff(440, 69)).toBeCloseTo(0, 5);
    expect(centsOff(220, 69)).toBeCloseTo(0, 5);
    expect(centsOff(880, 69)).toBeCloseTo(0, 5);
    expect(centsOff(midiToFreq(70), 69)).toBeCloseTo(100, 3);
    expect(centsOff(440 * 2 ** (-50 / 1200), 69)).toBeCloseTo(-50, 3);
    // a tritone either way stays in -600..600
    expect(Math.abs(centsOff(midiToFreq(75), 69))).toBeCloseTo(600, 3);
    expect(Math.abs(centsOff(midiToFreq(63) / 2, 69))).toBeLessThanOrEqual(600);
  });
});

describe('melodyTargets', () => {
  it('turns drawn notes into timed targets at the song tempo, with their lines', () => {
    const melody: Note[] = [
      { id: 'n1', pitch: 60, start: 0, length: 4, lineId: 'l1', syl: 0 },
      { id: 'n2', pitch: 64, start: 4, length: 2, lineId: 'l2', syl: 0 },
    ];
    const sec = { id: 's', kind: 'verse', label: '', lines: [{ id: 'l1', text: 'one' }, { id: 'l2', text: 'two' }], bars: [], melody } as unknown as SectionWithLines;
    const ts = melodyTargets(sec, 120);
    // a sixteenth at 120 bpm is 0.125 s
    expect(ts).toEqual([
      { midi: 60, start: 0, end: 0.5, line: 0, lineId: 'l1', syl: 0 },
      { midi: 64, start: 0.5, end: 0.75, line: 1, lineId: 'l2', syl: 0 },
    ]);
  });
});

describe('scoreRun', () => {
  it('a singer right on the notes scores 95 or more, every note green', () => {
    const r = scoreRun(singer(0), targets);
    expect(r.score).toBeGreaterThanOrEqual(95);
    expect(r.notes.every((n) => n.band === 'green')).toBe(true);
    expect(r.lines.map((l) => l.line)).toEqual([0, 1]);
  });

  it('an octave below still matches', () => {
    expect(scoreRun(singer(0, 0, -1), targets).score).toBeGreaterThanOrEqual(95);
  });

  it('80 cents off scores lower and lands amber', () => {
    const good = scoreRun(singer(0), targets).score;
    const r = scoreRun(singer(80), targets);
    expect(r.score).toBeLessThan(good - 20);
    expect(r.score).toBeGreaterThan(20);
    expect(r.notes.every((n) => n.band === 'amber')).toBe(true);
    expect(r.notes[0].centsAvg).toBeGreaterThan(60);
  });

  it('silence scores 0 with no coverage', () => {
    const r = scoreRun(pitchTrack(new Float32Array(SR * 5), SR), targets);
    expect(r.score).toBe(0);
    expect(r.coverage).toBe(0);
    expect(r.notes.every((n) => n.band === 'missed')).toBe(true);
  });

  it('a singer coming in a little late is lined up, not marked wrong', () => {
    expect(scoreRun(singer(0, 0.2), targets).score).toBeGreaterThanOrEqual(90);
  });

  it('scores each line on its own', () => {
    const r = scoreRun(singer([0, 0, 0, 0, 150, 150, 150, 150]), targets);
    expect(r.lines[0].score).toBeGreaterThanOrEqual(95);
    expect(r.lines[1].score).toBeLessThan(30);
  });
});

describe('key mode', () => {
  it('knows the notes of a key', () => {
    expect(keyTargets('C')).toEqual([0, 2, 4, 5, 7, 9, 11]);
    expect(keyTargets('A minor')).toEqual([9, 11, 0, 2, 4, 5, 7]);
    expect(keyTargets(null)).toBeNull();
  });

  it('notes held in the key score 90 or more; notes a key off score low', () => {
    const inKey = scoreKeyRun(singer(0), keyTargets('C')!);
    expect(inKey.score).toBeGreaterThanOrEqual(90);
    expect(inKey.notes.length).toBeGreaterThanOrEqual(6);
    const between = scoreKeyRun(singer(100), keyTargets('C')!);
    expect(between.score).toBeLessThan(inKey.score - 30);
  });
});

describe('weakest', () => {
  it('lists the worst sung notes first, leaving out missed ones', () => {
    const r = scoreRun(singer([0, 140, 0, 70, 0, 0, 0, 0]), targets);
    const w = weakest(r, 2);
    expect(w.map((n) => n.index)).toEqual([1, 3]);
  });

  it('says how far off a note was in plain words', () => {
    expect(describeMiss(-33)).toBe('about a third of a step flat');
    expect(describeMiss(52)).toBe('about half a step sharp');
    expect(describeMiss(8)).toBe('right on it');
    expect(describeMiss(-100)).toBe('about a whole step flat');
  });
});
