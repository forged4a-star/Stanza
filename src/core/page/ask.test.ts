import { describe, expect, it } from 'vitest';
import type { SectionWithLines } from '../model';
import { answer, askedAt, fewRhymes, spansOf } from './ask';
import { dayOf, fates, placeFor, worthShowing } from './drafts';

const part = (id: string, ...texts: [string, string][]) => ({ id, lines: texts.map(([lid, text]) => ({ id: lid, text, alts: [] })) }) as unknown as SectionWithLines;
const song = [part('v', ['a', 'I walk the road back home'], ['b', 'no one left to roam'], ['c', '']), part('r', ['d', 'bring me foam, stranger'])];

describe('asking about a word', () => {
  it('means the word under the caret, the last word, or the end of the line before an empty one', () => {
    expect(askedAt(song, 'a', 3)?.word).toBe('walk');
    expect(askedAt(song, 'a', -1)?.word).toBe('home');
    expect(askedAt(song, 'a', 25)?.word).toBe('home');
    expect(askedAt(song, 'c', 0)).toMatchObject({ word: 'roam', lineId: 'b' });
    expect(askedAt([part('v', ['x', ''])], 'x', 0)).toBeNull();
    expect(askedAt(song, 'nope', 0)).toBeNull();
  });
  it('lights rhymes everywhere and vowel echoes only in the same part', () => {
    const a = answer(song, askedAt(song, 'a', -1)!);
    expect(a.counts).toMatchObject({ a: 6, b: 5, d: 5 });
    expect(a.counts.c).toBeUndefined();
    const lit = (id: string, text: string) => (a.glows[id] ?? []).map((g) => `${g.kind}:${text.slice(g.from, g.to)}`);
    expect(lit('a', song[0].lines[0].text)).toEqual(['echo:road', 'rhyme:home']);
    expect(lit('b', song[0].lines[1].text)).toContain('rhyme:roam');
    expect(lit('d', song[1].lines[0].text)).toEqual(['rhyme:foam']);
    expect(a.echoes).toBe(true);
  });
  it('does not call a repeated word a rhyme mid-line', () => {
    const s = [part('v', ['a', 'home'], ['b', 'home is where I go'])];
    expect((answer(s, askedAt(s, 'a', -1)!).glows.b ?? []).some((g) => g.kind === 'rhyme')).toBe(false);
  });
  it('gives a few rhymes, and near ones when there are none', () => {
    expect(fewRhymes('home')).toContain('roam');
    expect(fewRhymes('home').length).toBeLessThanOrEqual(8);
    expect(fewRhymes('orange').length).toBeGreaterThan(0);
  });
  it('cuts text without losing any of it', () => {
    const s = spansOf('the road home', [{ from: 4, to: 8, kind: 'echo' }, { from: 9, to: 13, kind: 'rhyme' }]);
    expect(s.map((x) => x.text).join('')).toBe('the road home');
    expect(s.map((x) => x.kind)).toEqual([null, 'echo', null, 'rhyme']);
  });
});

describe('older drafts', () => {
  const now = [part('v', ['a', 'one'], ['b', 'two now'], ['c', 'three'])];
  const old = [part('v', ['a', 'One.'], ['b', 'two then'], ['x', 'cut'], ['c', 'three']), part('gone', ['y', 'lost part'])];
  it('knows what became of each line', () => {
    expect(fates(old, now)).toEqual({ a: { is: 'here' }, b: { is: 'rewritten', now: 'two now' }, x: { is: 'gone' }, c: { is: 'here' }, y: { is: 'gone' } });
  });
  it('puts a cut line back between its neighbours', () => {
    expect(placeFor(old, now, 'x')).toEqual({ sectionId: 'v', index: 2 });
    expect(placeFor([part('v', ['x', 'cut'], ['a', 'one'])], now, 'x')).toEqual({ sectionId: 'v', index: 0 });
    expect(placeFor(old, now, 'y')).toEqual({ sectionId: 'v', index: 3 });
    expect(placeFor(old, [], 'x')).toBeNull();
  });
  it('skips drafts with nothing different in them, but keeps named ones', () => {
    const d = (text: string, auto = true) => ({ auto, data: { sections: [part('v', ['a', text])] } });
    const [n, a, b, named, blank] = [d('now'), d('old'), d('old'), d('old', false), d('')];
    expect(worthShowing([n, a, b, named, blank], n.data)).toEqual([a, named]);
  });
  it('names days plainly', () => {
    const t = new Date(2026, 11, 26, 1).getTime();
    expect(dayOf(new Date(2026, 11, 26, 0, 30).getTime(), t)).toBe('Today');
    expect(dayOf(new Date(2026, 11, 25, 23, 50).getTime(), t)).toBe('Yesterday');
    expect(dayOf(new Date(2025, 11, 1).getTime(), t)).toMatch(/2025/);
  });
});
