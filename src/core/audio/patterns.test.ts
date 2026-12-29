import { describe, expect, it } from 'vitest';
import { PROGRESSIONS, realiseProgression } from '../music/suggest';
import { parseChord, parseKey } from '../music/theory';
import { buildSchedule, PATTERNS } from './patterns';

const at = (pattern: string, chords = ['C']) => buildSchedule([{ chords }], { bpm: 120, timeSig: [4, 4], pattern, instrument: 'piano', metronome: false });
const hits = (pattern: string) => [...new Set(at(pattern).notes.map((n) => Math.round(n.time / 0.25)))];

describe('rhythms from both apps in one list', () => {
  it('has each rhythm once', () => {
    expect(new Set(PATTERNS.map((p) => p.id)).size).toBe(PATTERNS.length);
    expect(PATTERNS.map((p) => p.id)).toEqual(expect.arrayContaining(['block', 'pulse', 'strum-folk', 'arp-updown', 'ballad', 'charleston', 'offbeat']));
  });
  it('the new ones land where they should', () => {
    expect(hits('ballad')).toEqual([0, 4, 6]);
    expect(hits('charleston')).toEqual([0, 3]);
    expect(hits('offbeat')).toEqual([1, 3, 5, 7]);
  });
  it('a two-chord bar still sounds both chords in every rhythm', () => {
    for (const p of PATTERNS) {
      const n = at(p.id, ['C', 'G']).notes;
      expect(n.some((x) => x.time < 1), p.id).toBe(true);
      expect(n.some((x) => x.time >= 1), p.id).toBe(true);
    }
  });
});

describe('smooth chord changes', () => {
  const upper = (smooth: boolean) => {
    const s = buildSchedule(['C', 'F', 'G', 'Am', 'E7', 'Bbmaj7'].map((c) => ({ chords: [c] })), { bpm: 120, timeSig: [4, 4], pattern: 'block', instrument: 'piano', metronome: false, smooth });
    return s.barTimes.map((t) => s.notes.filter((n) => Math.abs(n.time - t) < 0.1).map((n) => n.midi).sort((a, b) => a - b));
  };
  const travel = (v: number[][]) => v.slice(1).reduce((sum, c, i) => sum + Math.abs(c[c.length - 1] - v[i][v[i].length - 1]), 0);
  it('moves the hand less, keeps every note of the chord and its bass', () => {
    const a = upper(false);
    const b = upper(true);
    expect(travel(b)).toBeLessThan(travel(a));
    a.forEach((c, i) => {
      expect(new Set(b[i].map((m) => m % 12))).toEqual(new Set(c.map((m) => m % 12)));
      expect(b[i][0]).toBe(c[0]);
    });
  });
});

describe('ready-made progressions from both apps in one list', () => {
  it('no two are the same chords, and all of them can be played', () => {
    const seen = new Set<string>();
    for (const p of PROGRESSIONS) {
      const k = `${p.mode} ${p.roman.join(' ')}`;
      expect(seen.has(k), p.name).toBe(false);
      seen.add(k);
      for (const key of ['C', 'Bb', 'F#m']) for (const c of realiseProgression(p, parseKey(key)!)) expect(parseChord(c), `${p.name}: ${c}`).toBeTruthy();
    }
    expect(PROGRESSIONS.length).toBeGreaterThanOrEqual(25);
  });
});
