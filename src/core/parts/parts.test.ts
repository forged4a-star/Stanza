import { describe, expect, it } from 'vitest';
import type { SharedSong } from '../share/code';
import { chordPcs, parseChord, parseKey } from '../music/theory';
import { hearPhrase } from '../studio/phrase';
import { PLAYS } from '../studio/plays';
import { grooveLength, midiOf, parseTab, tabPhrase } from '../studio/tab';
import { partsLink, readParts, SITE } from './link';
import { aimNotes, bassPart, dronesFor, guessKey, harmonyAbove, keysPart, lengthOf, loopOf, partFor, slotsOf, type Chair, type PartsSong } from './parts';

const bars = (s: string) => s.split('|').map((b) => b.trim().split(/\s+/).filter(Boolean));
const sec = (kind: 'verse' | 'chorus' | 'bridge', chords: string, more: object = {}) => ({ kind, label: '', repeats: 1, bars: bars(chords), lines: [{ text: 'Hello from the other side of town', chords: [] }], melody: [], ...more });
const song = (o: Partial<SharedSong> = {}): PartsSong => ({
  song: { title: 'Glass', key: 'C', bpm: 120, capo: 0, timeSig: [4, 4], feel: '', sections: [sec('verse', 'C | G/B | Am7 | F | C | G/B | Am7 | F'), sec('chorus', 'F G | C Am | Dm7 G7 | C', { melody: [{ pitch: 69, start: 0, length: 4 }, { pitch: 67, start: 4, length: 4 }, { pitch: 64, start: 16, length: 16 }] })], ...o },
  feel: 'rock',
  energy: ['mid', 'high', 'low'],
});
const chairs = PLAYS.map((p) => p[0] as Chair);

describe('band parts', () => {
  it('every chair gets something to play in every section, in any time and tempo', () => {
    for (const timeSig of [[4, 4], [3, 4], [6, 8], [7, 8], [5, 4], [2, 2], [12, 8], [7, 16]] as [number, number][])
      for (const bpm of [40, 97, 220])
        for (const chair of chairs) {
          const ps = song({ timeSig, bpm });
          const want = (timeSig[0] * 4) / timeSig[1];
          const p = partFor(ps, chair);
          expect(p.sections.map((s) => s.bars)).toEqual([8, 4]);
          for (const s of p.sections) {
            expect(s.blocks.length).toBeGreaterThan(1);
            for (const b of s.blocks) {
              if (typeof b !== 'object') continue;
              if ('tab' in b) {
                for (const bar of parseTab(b.tab)) {
                  // chords start on eighths, so an odd sixteenth at the end of a 7/16 bar may be left silent
                  expect(Math.abs(bar.reduce((n, x) => n + x.beats, 0) - want), `${chair} ${timeSig} ${b.tab}`).toBeLessThan(0.26);
                  for (const n of bar.flatMap((x) => x.notes)) expect(n.fret! >= 0 && n.fret! <= 19).toBe(true);
                }
                expect(tabPhrase(b).length).toBeGreaterThan(0);
              }
              if ('groove' in b) for (const r of Object.values(b.groove)) expect(r.length).toBe(grooveLength(b));
              if ('hear' in b) for (const h of b.hear) expect(hearPhrase(h[1], h[2]).every((e) => (e.m ?? []).every((m) => m > 20 && m < 109))).toBe(true);
            }
            expect(s.full.length).toBeGreaterThan(s.without.length - 1);
            for (const e of [...s.full, ...s.without]) expect(Number.isFinite(e.t) && e.t >= 0).toBe(true);
          }
        }
  });
  it('the bass has each root when its chord comes, and is a half step away just before', () => {
    const slots = slotsOf(bars('C | F | G | Am'), 4);
    for (const energy of ['low', 'mid', 'high'] as const) {
      const line = bassPart(slots, energy);
      for (const s of slots) expect(line.find((n) => n.bar === s.bar && n.at === s.at)!.midi % 12).toBe(s.chord.root);
      // C falls to F, F and G climb, A climbs back to C
      if (energy !== 'low') expect(line.filter((n) => n.at === 3.5).map((n) => n.midi % 12)).toEqual([6, 6, 8, 11]);
    }
  });
  it('a slash chord puts its bass note in the bass, and tab sounds what it says', () => {
    const p = partFor(song(), 'bass').sections[0].blocks.find((b) => typeof b === 'object' && 'tab' in b) as { tab: string };
    const second = parseTab(p.tab)[1][0];
    expect(second.label).toBe('G/B');
    expect(midiOf(second.notes[0], 'bass')! % 12).toBe(11);
  });
  it('aim notes are in their chords and walk in small steps', () => {
    const slots = slotsOf(bars('Dm7 | G7 | Cmaj7 | A7 | Fsus2 | C5'), 4);
    const aim = aimNotes(slots);
    aim.forEach((m, i) => expect(chordPcs(slots[i].chord)).toContain(m % 12));
    expect(aim.slice(0, 3).map((m) => m % 12)).toEqual([5, 5, 4]);
    for (let i = 1; i < aim.length; i++) expect(Math.abs(aim[i] - aim[i - 1])).toBeLessThanOrEqual(7);
  });
  it('keys chords hold the right notes and move less than root shapes would', () => {
    const slots = slotsOf(bars('C | G | Am | F | Bbmaj7'), 4);
    const v = keysPart(slots);
    v.slice(0, 4).forEach((x, i) => expect(new Set(x.map((m) => m % 12))).toEqual(new Set(chordPcs(slots[i].chord))));
    for (const x of v) expect(x[x.length - 1] - x[0]).toBeLessThan(12);
    for (let i = 1; i < 4; i++) expect(Math.abs(v[i][0] - v[i - 1][0])).toBeLessThanOrEqual(3);
  });
  it('knows the key when nobody wrote it, a harmony that fits, and notes that can ring', () => {
    const ch = (s: string) => s.split(' ').map((x) => parseChord(x)!);
    expect(guessKey(ch('Em C G D'))).toEqual(parseKey('Em'));
    expect(guessKey(ch('Bb F Gm Eb'))).toEqual(parseKey('Bb'));
    expect(harmonyAbove(64, parseKey('C')!, parseChord('C'))).toBe(67);
    // a B would rub against a C chord, so the sung G gets the C above it
    expect(harmonyAbove(67, parseKey('C')!, parseChord('C'))).toBe(72);
    expect(dronesFor(slotsOf(bars('C | Am | F | G'), 4), parseKey('C')!)[0][0]).toBe(7); // C would rub against the B in G
    expect(dronesFor(slotsOf(bars('Em | C | G | Em'), 4), parseKey('Em')!)[0]).toEqual([7, 4]);
  });
  it('a repeated four bars is learned as four; chords only over the words still count', () => {
    expect(loopOf(bars('C|G|C|G|C|G'))).toHaveLength(2);
    expect(loopOf(bars('C|G|C|G|C'))).toHaveLength(5);
    const only = song({ sections: [{ ...sec('verse', ''), bars: [], lines: [{ text: 'one two three', chords: [{ syl: 2, chord: 'G' }, { syl: 0, chord: 'C' }] }] }] });
    expect(partFor(only, 'bass').sections[0].bars).toBe(2);
    expect(partFor(song({ sections: [] }), 'keys').sections).toEqual([]);
    const empty = partFor(song({ sections: [{ ...sec('verse', ''), bars: [] }] }), 'lead').sections[0];
    expect([empty.without, empty.full]).toEqual([[], []]);
  });
  it('the band to play along to leaves out exactly the one who is playing', () => {
    const got = (c: Chair) => new Set(partFor(song(), c).sections[1].without.map((e) => e.as ?? (e.drum === 'tick' || e.drum === 'tick1' ? 'click' : 'drums')));
    expect(got('bass')).toEqual(new Set(['drums', 'epiano', 'acoustic']));
    expect(got('drums')).toEqual(new Set(['click', 'bass', 'epiano', 'acoustic']));
    expect(got('keys').has('epiano')).toBe(false);
    expect(got('rhythm').has('acoustic')).toBe(false);
    expect(lengthOf(partFor(song(), 'bass').sections[1].full)).toBeCloseTo(8, 0);
  });
  it('a capo is played where it sounds', () => {
    const p = partFor(song({ capo: 3, sections: [sec('verse', 'Eb | Bb')] }), 'rhythm');
    const tab = p.sections[0].blocks.find((b) => typeof b === 'object' && 'tab' in b) as { tab: string; capo?: number };
    expect(tab.capo).toBe(3);
    const first = tabPhrase(tab).find((e) => e.i === 0)!;
    expect(new Set(first.m!.map((m) => m % 12))).toEqual(new Set([3, 7, 10]));
  });
});

describe('the link', () => {
  it('carries the whole song and who it is for, and is short enough to send', () => {
    const ps = song();
    ps.energy = ['mid', 'high'];
    const url = partsLink(ps, { chair: 'bass' });
    expect(url.startsWith(`${SITE}/parts#bass.`)).toBe(true);
    expect(url.length).toBeLessThan(900);
    expect(readParts(new URL(url).hash)).toEqual({ ps, chair: 'bass' });
    expect((readParts(new URL(partsLink(ps)).hash) as { chair: null }).chair).toBeNull();
  });
  it('can leave the words out, and keeps the chords that were over them', () => {
    const ps = song({ sections: [{ ...sec('verse', ''), bars: [], lines: [{ text: 'my secret', chords: [{ syl: 0, chord: 'C' }] }, { text: 'more', chords: [] }] }] });
    const r = readParts(new URL(partsLink(ps, { words: false })).hash) as { ps: PartsSong };
    expect(r.ps.song.sections[0].lines).toEqual([{ text: '', chords: [{ syl: 0, chord: 'C' }] }]);
  });
  it('a broken or foreign link says so and never throws', () => {
    const url = partsLink(song());
    for (const bad of ['', '#', '#bass.', '#bass.!!', '#x.AAAA', new URL(url).hash.slice(0, -30)]) expect(readParts(bad)).toHaveProperty('error');
  });
});
