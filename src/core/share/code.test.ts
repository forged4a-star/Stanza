import { describe, expect, it } from 'vitest';
import { parseSpec, encodeStyle } from '../cards/spec';
import { encodeStrum } from '../audio/strumCode';
import type { CustomStrum } from '../audio/strums';
import { decodeShare, encodeShare, type Shared, type SharedSong } from './code';

/** made by the piano chord app itself */
const OLD = 'MTS1.eyJtIjpbeyJuYW1lIjoiSG9tZSIsIm4iOls0OCw2MCw2NCw2N119XSwicyI6W3sibmFtZSI6IlBvcmNoIGNhZsOpIiwia2V5IjoiRyIsImJwbSI6OTIsImNhcG8iOjIsImZlZWwiOiJiYWxsYWQiLCJiYXNzIjp0cnVlLCJkcnVtcyI6ZmFsc2UsInBhcnRzIjpbeyJuIjoiVmVyc2UiLCJ4IjoyLCJjIjpbIkciLCJEL0YjIEVtNyIsIkNhZGQ5Il0sInciOiJHICAgICAgICBEXG5MaWdodCBvbiB0aGUgd2F0ZXJcblxuRW1cblNsb3cgYWdhaW4ifSx7Im4iOiJTb2xvIiwieCI6MSwiYyI6WyJFbSJdLCJ3IjoiIn1dfV19.bnoyup~';
const ok = (text: string) => {
  const r = decodeShare(text);
  if (!r || 'error' in r) throw new Error(JSON.stringify(r));
  return r as Shared;
};
const strum: CustomStrum = { id: 'x', name: 'Campfire', resolution: 'eighth', steps: ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'], spread: 'normal' };
const song: SharedSong = {
  title: 'Café 🌙', key: 'Am', bpm: 77, capo: 3, feel: 'ballad', timeSig: [3, 4],
  sections: [{ kind: 'chorus', label: 'Last chorus', repeats: 2, bars: [['Am', 'F'], ['C']], lines: [{ text: 'one two', chords: [{ syl: 1, chord: 'G' }] }], melody: [{ pitch: 60, start: 0, length: 4 }] }],
};

describe('codes from the piano chord app', () => {
  it('open with their macros and songs', () => {
    const r = ok(OLD);
    expect(r.macros).toEqual([{ name: 'Home', n: [48, 60, 64, 67] }]);
    const s = r.songs[0];
    expect(s).toMatchObject({ title: 'Porch café', key: 'G', bpm: 92, capo: 2, feel: 'ballad' });
    expect(s.sections.map((p) => [p.kind, p.label, p.repeats])).toEqual([['verse', '', 2], ['custom', 'Solo', 1]]);
    expect(s.sections[0].bars).toEqual([['G'], ['D/F#', 'Em7'], ['Cadd9']]);
    expect(s.sections[0].lines.map((l) => l.text)).toEqual(['Light on the water', 'Slow again']);
    expect(s.sections[0].lines[0].chords.map((c) => c.chord)).toEqual(['G', 'D']);
    expect(s.sections[1].bars).toEqual([['Em']]);
  });
  it('open inside a longer message, with line breaks a chat app added', () => {
    expect(ok(`hey try this:\n${OLD.replace(/(.{40})/g, '$1\n')}\nlet me know`).songs).toHaveLength(1);
  });
  it('are refused when changed or cut off', () => {
    for (const bad of [OLD.replace('eyJ', 'eyK'), OLD.slice(0, 200), OLD.slice(0, 200) + '~', 'MTS1.']) expect(decodeShare(bad)).toHaveProperty('error');
  });
});

describe('one code for everything', () => {
  const card = { name: 'Night', spec: parseSpec({}) };
  it('carries macros, songs, strums and card styles there and back', () => {
    const r = ok(encodeShare({ macros: [{ name: 'A', n: [60, 64] }], songs: [song], strums: [strum], cards: [card] }));
    expect(r.macros).toEqual([{ name: 'A', n: [60, 64] }]);
    expect(r.songs).toEqual([song]);
    expect(r.strums[0]).toMatchObject({ name: 'Campfire', steps: strum.steps, spread: 'normal' });
    expect(r.cards[0].name).toBe('Night');
  });
  it('still opens strum and card codes made before', () => {
    expect(ok(encodeStrum(strum)).strums[0].name).toBe('Campfire');
    expect(ok(encodeStyle(card.spec, 'Night')).cards[0].name).toBe('Night');
  });
  it('is refused when damaged; old look codes are explained; plain words are not a code', () => {
    const c = encodeShare({ songs: [song] });
    expect(decodeShare(c.slice(0, 60) + (c[60] === 'A' ? 'B' : 'A') + c.slice(61))).toHaveProperty('error');
    expect(decodeShare(c.slice(0, -4))).toHaveProperty('error');
    expect(decodeShare('stanza-look/1/neon/dark/-~k')).toHaveProperty('error');
    expect(decodeShare('[Verse]\nAm  F\nhello there')).toBeNull();
  });
  it('junk inside a valid code is cleaned, not trusted', () => {
    const r = ok(encodeShare({ macros: [{ name: 5, n: [60, 'x', 999, 60] }], songs: [null, { title: {}, bpm: 9999, capo: -4, key: 'H', sections: [{ kind: 'nope', repeats: 99, bars: [['zzz', 'C']], lines: [{ text: 3 }] }] }] } as never));
    expect(r.macros).toEqual([{ name: 'Macro', n: [60] }]);
    expect(r.songs).toHaveLength(1);
    expect(r.songs[0]).toMatchObject({ title: '', bpm: 300, capo: 0, key: null });
    expect(r.songs[0].sections[0]).toMatchObject({ kind: 'custom', repeats: 4, bars: [['C']] });
  });
});
