import { describe, expect, it } from 'vitest';
import type { SectionKind, SectionWithLines } from '../model';
import { SONGCRAFT } from '../studio/songcraft';
import { cleanStudio, freshStudio, mergeStudio } from '../studio/progress';
import { heartNow, nextNote, notesFor, spotNotes, wordsChanged } from './coach';
import { pairUp } from './compare';
import { DRILLS, drillById, drillOrder, MIXES } from './lessons';
import { draftText, promptFor, readBack, withGaps } from './prompt';
import { cleanMix, openMixes } from './session';

/** song(['verse','a','b'], ['chorus','c']): line ids are "0-0", "0-1", … */
const song = (...parts: [SectionKind, ...string[]][]): SectionWithLines[] =>
  parts.map(([kind, ...lines], s) => ({
    id: `s${s}`, songId: 'x', kind, label: '', sort: s, collapsed: false, feeling: '', intensity: null, bars: [], melody: [], repeats: 1,
    lines: lines.map((text, l) => ({ id: `${s}-${l}`, sectionId: `s${s}`, sort: l, text, locked: false, alts: [], chords: [] })),
  }));
const ids = (s: SectionWithLines[], id: string) => notesFor(s, { id, text: '' }).map((n) => n.id);
const HEART = 'I left the light on for you';

describe('the coach', () => {
  it('counts changed words, not letters or commas', () => {
    expect(wordsChanged('I will wait for you', 'I would wait, for you')).toBe(1);
    expect(wordsChanged('wait for you', 'wait here for you')).toBe(1);
    expect(wordsChanged('a b c', 'x y z')).toBe(3);
    expect(wordsChanged('', '')).toBe(0);
  });
  it('a line said once should come back', () => expect(ids(song(['verse', 'one', HEART])
, '0-1')).toEqual(['once']));
  it('a part that is sung twice counts as coming back', () => {
    const s = song(['chorus', HEART]);
    s[0].repeats = 2;
    expect(ids(s, '0-0')).toEqual(['nothing-between']);
  });
  it('coming back at once is not a new meaning', () => expect(ids(song(['chorus', HEART, HEART]), '0-0')).toEqual(['nothing-between']));
  it('with something between, it asks what the line means now', () => {
    const n = notesFor(song(['verse', 'one', HEART], ['verse', 'two', 'three', HEART]), { id: '0-1', text: '' });
    expect(n.map((x) => x.id)).toEqual(['meaning']);
    expect(n[0]).toMatchObject({ lineId: '1-2', where: 'Verse 2, line 3', found: 'The line comes back after 2 new lines.' });
  });
  it('three times the same: is the last one on purpose', () => expect(ids(song(['verse', HEART], ['verse', 'x', HEART], ['verse', 'y', HEART]), '0-0')).toEqual(['meaning', 'last-time']));
  it('one changed word is the idea working, so it says nothing against it', () => {
    const got = ids(song(['verse', HEART], ['verse', 'x', HEART], ['verse', 'y', 'I left the light on for me']), '0-0');
    expect(got).toEqual(['meaning']);
  });
  it('many changed words are pointed at where they are', () => expect(notesFor(song(['verse', HEART], ['verse', 'x', 'I left the door on with him']), { id: '0-0', text: '' })[0]).toMatchObject({ id: 'too-many', lineId: '1-1' }));
  it('a line in the middle has no room after it', () => expect(ids(song(['verse', 'a', HEART, 'b']), '0-1')).toEqual(['once', 'middle']));
  it('gives one at a time, and stops when there is no more', () => {
    const n = notesFor(song(['verse', 'a', HEART, 'b']), { id: '0-1', text: '' });
    expect([nextNote(n, [])?.id, nextNote(n, ['once'])?.id, nextNote(n, ['once', 'middle'])]).toEqual(['once', 'middle', null]);
  });
  it('finds the line again after it moves or is rewritten', () => {
    const s = song(['verse', 'new', HEART]);
    expect(heartNow(s, { id: '0-0', text: HEART })?.id).toBe('0-1');
    expect(heartNow(s, { id: '0-0', text: 'gone' })).toEqual({ id: '0-0', text: 'new' });
    expect(heartNow(s, { id: 'nope', text: 'gone' })).toBeNull();
  });
  it('every note leads to a passage and a drill that exist', () => {
    const L = SONGCRAFT.find((l) => l.id === 'song-3-4')!;
    const all = [song(['verse', 'a', HEART, 'b']), song(['chorus', HEART, HEART]), song(['verse', HEART], ['verse', 'x', HEART], ['verse', HEART]), song(['verse', HEART], ['verse', 'I left the door on with him'])].flatMap((s) => notesFor(s, { id: s[0].lines.find((l) => l.text === HEART)!.id, text: HEART }));
    expect(new Set(all.map((n) => n.id)).size).toBe(6);
    for (const n of all) expect([L.covers.some(([t]) => t === n.see), !!drillById(n.drill)], n.id).toEqual([true, true]);
  });
});

describe('one spot', () => {
  it('about a line it was only asked about, it does not claim you chose it', () => {
    const n = spotNotes(song(['verse', 'one', HEART]), { lineId: '0-1' })[0];
    expect([n.id, n.found]).toEqual(['once', 'The song says this line once.']);
  });
  it('about a part, it looks at the line that comes back most', () => {
    const s = song(['verse', 'one', 'two'], ['chorus', 'x', HEART], ['verse', 'three', HEART]);
    expect(spotNotes(s, { sectionId: 's1' })[0].id).toBe('meaning');
    expect(spotNotes(s, { sectionId: 's0' })[0].found).toBe('No line in Verse 1 comes back anywhere in the song.');
    expect(spotNotes(song(['verse', '']), { sectionId: 's0' })).toEqual([]);
  });
});

describe('the prompt', () => {
  const s = song(['verse', 'one', HEART], ['chorus', 'two']);
  it('holds the draft, the line, the facts, and the rules', () => {
    const p = promptFor({ sections: s, heart: { id: '0-1', text: HEART }, lesson: { title: 'T', idea: 'I.' }, notes: notesFor(s, { id: '0-1', text: HEART }) });
    for (const x of ['[Verse]\none\n' + HEART, `“${HEART}”`, 'The song says it once', 'One note at a time', 'unless I ask', 'square brackets']) expect(p).toContain(x);
  });
  it('starts with the spot you asked about', () => expect(promptFor({ sections: s, heart: null, spot: 'x in y', lesson: { title: 'T', idea: 'I.' }, notes: [] })).toContain('Start with this spot: x in y'));
  it('its own format reads back as the same song', () => {
    const back = readBack(draftText(s), s);
    expect(back.map((p) => p.into)).toEqual(['s0', 's1']);
    expect(back.flatMap((p) => p.lines).some((l) => l.isNew)).toBe(false);
  });
  it('reads what an AI really sends: chat, bold names, code marks, a new part', () => {
    const back = readBack(`Here is your song:\n\n**[Verse]**\n\`\`\`\none\n${HEART}\n\n[Bridge]\nnew one\n\n[Chorus]\ntwo again\n`, s);
    expect(back.map((p) => [p.name, p.into, p.lines.length])).toEqual([['Verse', 's0', 2], ['Bridge', null, 1], ['Chorus', 's1', 1]]);
    expect(back[2].lines[0].isNew).toBe(true);
  });
  it('one part alone goes where its own number says', () => {
    const v = song(['verse', 'a'], ['verse', 'b']);
    expect(readBack('[Verse 2]\nnew words', v).map((p) => [p.name, p.into])).toEqual([['Verse 2', 's1']]);
    expect(readBack('[Verse 1]\nfirst words\n\n[Verse 2]\nmore words\n\n[Verse 3] (x2)\nlast words', v).map((p) => p.into)).toEqual(['s0', 's1', null]);
    expect(readBack('[Verse 1]\nnew\n', song(['verse', 'a']))[0].into).toBe('s0');
  });
  it('a sung line without words keeps its place', () => {
    expect(withGaps(['a', '', 'b'], ['A', 'B', 'C'])).toEqual(['A', '', 'B', 'C']);
    expect(withGaps(['a', '', 'b'], ['A'])).toEqual(['A', '']);
  });
  it('nothing in, nothing out', () => expect(readBack('  \n', s)).toEqual([]));
});

describe('side by side', () => {
  it('puts each line beside what became of it', () => {
    const was = song(['verse', 'a', 'b', 'c'], ['bridge', 'gone']);
    const now = song(['verse', 'a', 'B2', 'c']);
    now[0].lines.push({ ...now[0].lines[0], id: 'n', text: 'new' });
    now[0].lines.splice(2, 1);
    expect(pairUp(was, now).map((p) => [p.name, p.rows.map((r) => [r.was?.text ?? '', r.now?.text ?? '', r.same])])).toEqual([
      ['Verse', [['a', 'a', true], ['b', 'B2', false], ['c', '', false], ['', 'new', false]]],
      ['Bridge', [['gone', '', false]]],
    ]);
  });
});

describe('side by side, retyped', () => {
  it('knows a line by its words when it was typed again or brought back', () => {
    const was = song(['verse', 'one', 'two', 'three']);
    const now = song(['verse', 'one', 'three']);
    now[0].lines.forEach((l) => (l.id = 'new' + l.id));
    expect(pairUp(was, now)[0].rows.map((r) => [r.was?.text ?? '', r.now?.text ?? '', r.same])).toEqual([['one', 'one', true], ['two', '', false], ['three', 'three', true]]);
  });
});

describe('practice', () => {
  it('drills and mixes belong to lessons that exist', () => {
    for (const x of [...DRILLS, ...MIXES]) expect(SONGCRAFT.some((l) => l.id === x.lesson)).toBe(true);
    expect(new Set(DRILLS.map((d) => d.id)).size).toBe(DRILLS.length);
  });
  it('brings back what was hard, then what is new', () => {
    const [a, b, c, ...rest] = DRILLS.map((d) => d.id);
    expect(drillOrder({ [a]: { n: 1, t: 9, hard: 0 }, [c]: { n: 0, t: 5, hard: 1 } }).map((d) => d.id)).toEqual([c, b, ...rest, a]);
  });
  it('a Mix survives being saved, and junk does not', () => {
    const s = { lesson: 'song-3-4', prompt: 'p', heart: { id: 'l', text: 'x' }, raw: 'r', seen: ['once'], t: 2, hid: 1 };
    const d = cleanMix(JSON.parse(JSON.stringify({ sessions: { a: s, b: { ...s, t: 3 }, c: { ...s, done: 1 }, d: 4 }, boxes: { x: ['a', 3], y: 1 } })));
    expect(d.sessions.a).toEqual(s);
    expect([openMixes(d, 'song-3-4'), d.boxes]).toEqual([['b', 'a'], { x: ['a', ''] }]);
    const own = { ...s, prompt: '', taken: 1 };
    expect(openMixes(cleanMix({ sessions: { a: own, b: { ...own, heart: null } } }), 'song-3-4')).toEqual(['a']);
    expect(cleanMix(null)).toEqual({ sessions: {}, boxes: {} });
  });
  it('what you practiced is kept, and two devices combine', () => {
    const a = cleanStudio({ prac: { x: { n: 2, t: 5, hard: 1 }, bad: 3 } });
    expect(a.prac).toEqual({ x: { n: 2, t: 5, hard: 1 } });
    const b = { ...freshStudio(), prac: { x: { n: 3, t: 9, hard: 0 as const } } };
    expect(mergeStudio(a, b).prac.x).toEqual({ n: 3, t: 9, hard: 0 });
  });
});
