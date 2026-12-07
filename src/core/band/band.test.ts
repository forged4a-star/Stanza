import { describe, expect, it } from 'vitest';
import type { SongDoc } from '../model';
import { arrange } from './arrange';
import { bassLine } from './bass';
import { bounce } from './bounce';
import { DRUM_KINDS, renderDrum } from './drums';
import { FEELS, GROOVES, ENERGIES } from './grooves';
import { defaultBand, energyFor, parseBand } from './settings';

const SR = 22050;
const peak = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const finite = (x: Float32Array) => x.every((v) => Number.isFinite(v));
/** zero crossings per second: low for a kick, high for a hat */
const zcr = (x: Float32Array, sr: number) => {
  let n = 0;
  for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 !== x[i] < 0) n++;
  return (n * sr) / x.length;
};

function song(sections: { id: string; kind: string; bars: string[][]; intensity?: number | null }[], bpm = 120): SongDoc {
  return {
    song: { id: 's', title: 'T', folderId: null, status: 'draft', pinned: false, tags: [], key: 'C', bpm, timeSig: [4, 4], capo: 0, createdAt: 0, updatedAt: 0, openedAt: 0, deletedAt: null },
    sections: sections.map((s, i) => ({ id: s.id, songId: 's', kind: s.kind, label: '', position: i, feeling: '', intensity: s.intensity ?? null, bars: s.bars.map((chords) => ({ chords })), melody: [], lines: [] })),
  } as unknown as SongDoc;
}

describe('drums', () => {
  it('every drum is finite, under full scale, and the same every time', () => {
    for (const k of DRUM_KINDS) {
      const x = renderDrum(k, SR);
      expect(x.length).toBeGreaterThan(100);
      expect(finite(x)).toBe(true);
      expect(peak(x)).toBeLessThan(1);
      expect(peak(x)).toBeGreaterThan(0.1);
      expect(renderDrum(k, SR)).toEqual(x);
    }
  });

  it('the kick is low and the hat is high', () => {
    expect(zcr(renderDrum('kick', SR), SR)).toBeLessThan(400);
    expect(zcr(renderDrum('hat', SR), SR)).toBeGreaterThan(3000);
  });
});

describe('grooves', () => {
  it('every feel has 16 steps at each energy, and High is busier than Low', () => {
    const hits = (g: (typeof GROOVES)['pop']['low']) => [g.kick, g.snare, g.hat, g.open].flat().filter((v) => v > 0).length;
    for (const f of FEELS) {
      for (const e of ENERGIES) {
        const g = GROOVES[f][e];
        for (const part of [g.kick, g.snare, g.hat, g.open]) expect(part).toHaveLength(16);
        expect(g.kick.some((v) => v > 0)).toBe(true);
      }
      expect(hits(GROOVES[f].high)).toBeGreaterThan(hits(GROOVES[f].low));
    }
  });
});

describe('bass', () => {
  const bar = 2; // seconds

  it('follows the roots of the chords in the bar', () => {
    const mid = bassLine(['C', 'Am'], 'mid', bar);
    expect(mid[0].time).toBe(0);
    expect(mid[0].midi % 12).toBe(0);
    const second = mid.find((n) => n.time === 1)!;
    expect(second.midi % 12).toBe(9);
    // slash chords play their bass note
    expect(bassLine(['C/G'], 'low', bar)[0].midi % 12).toBe(7);
  });

  it('low holds, mid adds the fifth, high pumps eighths', () => {
    const low = bassLine(['G'], 'low', bar);
    expect(low).toHaveLength(1);
    expect(low[0].dur).toBeCloseTo(bar, 1);
    const mid = bassLine(['G'], 'mid', bar);
    expect(mid.map((n) => (n.midi - mid[0].midi + 120) % 12)).toContain(7);
    expect(bassLine(['G'], 'high', bar).length).toBe(8);
    for (const n of [...low, ...mid]) expect(n.midi).toBeGreaterThanOrEqual(28), expect(n.midi).toBeLessThanOrEqual(47);
  });

  it('nothing for an empty bar or an unknown chord', () => {
    expect(bassLine([], 'mid', bar)).toEqual([]);
    expect(bassLine(['??'], 'mid', bar)).toEqual([]);
  });
});

describe('settings', () => {
  it('prefills energy from intensity, else chorus high, verse mid, intro low', () => {
    const doc = song([
      { id: 'i', kind: 'intro', bars: [['C']] },
      { id: 'v', kind: 'verse', bars: [['C']] },
      { id: 'c', kind: 'chorus', bars: [['F']] },
      { id: 'b', kind: 'bridge', bars: [['G']], intensity: 0.1 },
    ]);
    const b = defaultBand(doc);
    expect(b.energy).toEqual({ i: 'low', v: 'mid', c: 'high', b: 'low' });
    expect(b.feel).toBe('pop');
    expect(energyFor(doc.sections[2], b)).toBe('high');
  });

  it('parseBand cleans garbage', () => {
    const b = parseBand({ feel: 'polka', energy: { a: 'loud', b: 'high' }, mute: { drums: 'yes', bass: true }, level: { drums: 7, bass: -1, chords: 0.5 } });
    expect(b.feel).toBe('pop');
    expect(b.energy).toEqual({ b: 'high' });
    expect(b.mute).toEqual({ drums: false, bass: true, chords: false });
    expect(b.level).toEqual({ drums: 1, bass: 0, chords: 0.5 });
    expect(parseBand(null).feel).toBe('pop');
  });
});

describe('arrange', () => {
  it('lays the parts end to end at the song tempo', () => {
    const doc = song([
      { id: 'v', kind: 'verse', bars: [['C'], ['G'], ['Am'], ['F']] },
      { id: 'c', kind: 'chorus', bars: [['F'], ['G']] },
    ]);
    const a = arrange(doc, defaultBand(doc));
    // 6 bars of 4/4 at 120 bpm = 12 s
    expect(a.length).toBeCloseTo(12, 6);
    expect(a.parts).toEqual([
      { sectionId: 'v', start: 0, end: 8, energy: 'mid' },
      { sectionId: 'c', start: 8, end: 12, energy: 'high' },
    ]);
    expect(a.drums.every((d) => d.time >= 0 && d.time < 12)).toBe(true);
    // a crash opens the high chorus, and a fill leads into it
    expect(a.drums.some((d) => d.kind === 'crash' && Math.abs(d.time - 8) < 1e-6)).toBe(true);
    expect(a.drums.some((d) => d.kind === 'tom' && d.time > 7 && d.time < 8)).toBe(true);
    expect(a.bass.length).toBeGreaterThan(0);
    expect(a.chords.length).toBeGreaterThan(0);
  });

  it('parts with no chords are skipped', () => {
    const doc = song([
      { id: 'v', kind: 'verse', bars: [] },
      { id: 'c', kind: 'chorus', bars: [['F']] },
    ]);
    expect(arrange(doc, defaultBand(doc)).parts.map((p) => p.sectionId)).toEqual(['c']);
  });
});

describe('bounce', () => {
  const doc = song([
    { id: 'v', kind: 'verse', bars: [['C'], ['G']] },
    { id: 'c', kind: 'chorus', bars: [['F'], ['C']] },
  ], 140);

  it('renders the song to finite audio, never over 0.98', () => {
    const b = defaultBand(doc);
    const a = arrange(doc, b);
    const x = bounce(a, SR, b);
    expect(x.length).toBeGreaterThanOrEqual(Math.floor(a.length * SR));
    expect(x.length).toBeLessThan(Math.floor((a.length + 3) * SR));
    expect(finite(x)).toBe(true);
    expect(peak(x)).toBeLessThanOrEqual(0.98);
    expect(peak(x)).toBeGreaterThan(0.05);
  });

  it('a muted part leaves silence where only it played', () => {
    const drumsOnly = song([{ id: 'v', kind: 'verse', bars: [[], []] }]);
    const b = defaultBand(drumsOnly);
    const a = arrange(drumsOnly, b);
    expect(a.parts).toHaveLength(1);
    expect(peak(bounce(a, SR, b))).toBeGreaterThan(0.05);
    expect(peak(bounce(a, SR, { ...b, mute: { ...b.mute, drums: true } }))).toBe(0);
  });

  it('levels scale a part', () => {
    const b = defaultBand(doc);
    const a = arrange(doc, b);
    const quiet = { ...b, mute: { drums: false, bass: true, chords: true }, level: { ...b.level, drums: 0.2 } };
    const loud = { ...quiet, level: { ...quiet.level, drums: 0.8 } };
    expect(peak(bounce(a, SR, loud))).toBeGreaterThan(peak(bounce(a, SR, quiet)) * 2);
  });
});
