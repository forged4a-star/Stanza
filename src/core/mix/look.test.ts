import { describe, expect, it } from 'vitest';
import type { SectionKind, SectionWithLines } from '../model';
import { SONGCRAFT } from '../studio/songcraft';
import { coachNotes, spotNotes } from './coach';
import { drillById, DRILLS, MIXES, nextMix } from './lessons';
import { lookAt } from './look';
import { opinionFor, readBack } from './prompt';

const song = (...parts: [SectionKind, ...string[]][]): SectionWithLines[] =>
  parts.map(([kind, ...lines], i) => ({ id: `s${i}`, kind, label: '', repeats: 1, bars: [], melody: [], lines: lines.map((text, k) => ({ id: `s${i}l${k}`, text })) }) as unknown as SectionWithLines);
const ids = (s: SectionWithLines[], title = '') => lookAt(s, title).notes.map((n) => n.id);
const find = (s: SectionWithLines[], id: string, title = '') => lookAt(s, title).notes.find((n) => n.id === id || n.id.startsWith(`${id}-`));

const chorus: [SectionKind, ...string[]] = ['chorus', 'Leave the radio on', 'Leave it on for me'];

describe('the numbers', () => {
  it('counts a repeated part every time it is sung', () => {
    const s = song(['verse', 'one tall tree', 'two small birds'], chorus, chorus);
    s[1].repeats = 2;
    const k = lookAt(s);
    expect([k.heard, k.fresh]).toEqual([8, 4]);
    expect(k.parts.map((p) => [p.name, p.lines, p.syllables])).toEqual([['Verse', 2, 3], ['Chorus', 2, 5.5], ['Chorus', 2, 5.5]]);
  });
  it('hears loose rhymes as partners', () => {
    expect(lookAt(song(['verse', 'you held the light', 'I took the coat', 'you took my side', 'a paper boat'])).parts[0].rhyme).toBe('ABAB');
  });
  it('an empty song, or one with only a sung line, is nothing to count', () => {
    expect(lookAt([])).toMatchObject({ heard: 0, fresh: 0, notes: [] });
    expect(lookAt(song(['verse', '', ' '])).heard).toBe(0);
    expect(() => lookAt(song(['verse', '???', '—', '12']))).not.toThrow();
  });
});

describe('what it finds', () => {
  it('nothing that comes back, unless something does', () => {
    const v = ['a cold spoon', 'the bus is late', 'my father hums', 'a blue door', 'nine stairs', 'the dog knows', 'salt on glass', 'one shoe'];
    expect(ids(song(['verse', ...v]))).toContain('nothing-returns');
    expect(ids(song(['verse', ...v, v[0]]))).not.toContain('nothing-returns');
  });
  it('a second verse made of the first one', () => {
    const a: [SectionKind, ...string[]] = ['verse', 'The kitchen window rattles', 'your coffee going cold'];
    expect(find(song(a, ['verse', 'That kitchen window rattled', 'with coffee going colder']), 'verse-again')?.where).toBe('Verse 2');
    expect(ids(song(a, ['verse', 'Two states away by morning', 'a motel key, a map']))).not.toContain('verse-again');
    // a refrain is not held against it, and a verse sung again whole is said plainly
    expect(ids(song(a, ['verse', 'Two states away by morning', a[1]]))).not.toContain('verse-again');
    expect(find(song(a, a), 'verse-again')?.found).toBe('Every line here was already in Verse 1.');
  });
  it('a feeling that is named, and where', () => {
    const n = find(song(['verse', 'The train pulls in', 'I am so lonely and empty']), 'named')!;
    expect([n.lineId, n.lesson]).toEqual(['s0l1', 'song-2-1']);
    expect(n.found).toContain('“lonely” and “empty”');
  });
  it('a long odd line is a question once, and something to keep when it returns', () => {
    const odd = 'I counted every single window on the way back home from your mother’s';
    const s = song(['verse', 'the car was cold', 'the road was long', odd, 'the sky was low']);
    expect(find(s, 'long')?.keep).toBeUndefined();
    const twice = song(['verse', 'the car was cold', 'the road was long', odd, 'the sky was low'], ['outro', odd]);
    expect(find(twice, 'odd')).toMatchObject({ keep: true, lineId: 's0l2' });
  });
  it('a worn phrase and a worn rhyme are said once, however often they are sung', () => {
    const c: [SectionKind, ...string[]] = ['chorus', 'You set me on fire', 'my only desire'];
    const got = ids(song(c, c));
    expect(got.filter((x) => x.startsWith('heard-') || x.startsWith('rhyme-'))).toHaveLength(2);
  });
  it('a title nobody sings', () => {
    const v: [SectionKind, ...string[]] = ['verse', 'a cold spoon', 'the bus is late', 'my father hums', 'a blue door', 'nine stairs', 'the dog knows'];
    expect(ids(song(v), 'Porch Light')).toContain('title');
    expect(ids(song(v), 'Blue door')).not.toContain('title');
    expect(ids(song(v), '')).not.toContain('title');
  });
  it('each thing has its own name, its own line, a passage to read and a drill that is there', () => {
    const s = song(['verse', 'I am sad and lonely tonight', 'You just really set my heart on fire', 'light', 'my one desire, the light of the night'], ['verse', 'I am sad and lonely and light', 'heart on fire tonight'], ['chorus', 'I am so sad and lonely tonight', 'all my heart is on fire']);
    const k = lookAt(s, 'Nobody');
    expect(k.notes.length).toBeGreaterThan(4);
    expect(new Set(k.notes.map((n) => n.id)).size).toBe(k.notes.length);
    for (const n of k.notes) {
      const L = SONGCRAFT.find((l) => l.id === n.lesson)!;
      expect(L.covers.map(([t]) => t), n.id).toContain(n.see);
      if (n.drill) expect(drillById(n.drill), n.drill).toBeTruthy();
      expect(s.some((x) => x.lines.some((l) => l.id === n.lineId)), n.id).toBe(true);
    }
  });
});

describe('the same analyzer everywhere', () => {
  const s = song(['verse', 'I feel lonely and empty', 'the kettle clicks'], chorus);
  it('coaching a line includes what was counted about it', () => {
    expect(spotNotes(s, { lineId: 's0l0' })[0].id).toBe('named-s0');
    expect(spotNotes(s, { lineId: 's0l1' }).some((n) => n.id.startsWith('named'))).toBe(false);
    expect(spotNotes(s, { sectionId: 's0' })[0].id).toBe('named-s0');
  });
  it('a Mix starts with what its lesson is about', () => {
    const h = { id: 's1l0', text: 'Leave the radio on' };
    expect(coachNotes(s, h, 'song-2-1')[0].id).toBe('named-s0');
    expect(coachNotes(s, h, 'song-3-4').some((n) => n.lesson !== 'song-3-4')).toBe(false);
  });
  it('the prompt keeps counts and opinions apart, and what comes back still fits the song', () => {
    const p = opinionFor(s, lookAt(s));
    for (const x of ['facts, not opinions', '“My opinion:”', 'No score', 'tell me to keep it', '[Chorus]\nLeave the radio on']) expect(p).toContain(x);
    expect(readBack('[Verse]\nnew words', s)[0].into).toBe('s0');
  });
});

describe('drills and Mixes', () => {
  it('each drill asks for something in every box, and a Mix has enough to write from', () => {
    for (const d of DRILLS) expect(d.boxes.length > 1 && d.boxes.every((b) => b.label && b.hint), d.id).toBe(true);
    for (const m of MIXES) expect(m.prompts.length, m.lesson).toBe(5);
    expect(new Set(MIXES.map((m) => m.lesson)).size).toBe(MIXES.length);
  });
  it('offers the Mix for the furthest lesson you finished', () => {
    expect(nextMix({}).lesson).toBe('song-3-4');
    expect(nextMix({ 'song-1-9': 1, 'song-2-6': 1, 'song-2-8': 1 }).lesson).toBe('song-2-6');
  });
});
