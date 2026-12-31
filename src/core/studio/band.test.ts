import { describe, expect, it } from 'vitest';
import { BAND, BAND_LEVELS, BAND_PARTS, inPart, neededFor, placeOf, usedBy } from './band';
import { PLAYS } from './plays';
import { LESSONS, lessonQuestions, plain, type Block } from './content';
import { clipChords, hearPhrase, parseLine, staffPhrase, type Phrase } from './phrase';
import { Plan } from './plan';
import { freshStudio } from './progress';
import { finishLesson, isKnown } from './review';
import { searchLearn } from './searchLearn';
import { SONGCRAFT, TOOL_LABEL } from './songcraft';
import { staffSvg } from './staff';
import { grooveLength, groovePhrase, parseTab, tabPhrase } from './tab';
import { T } from './theory';

const blocks = BAND.flatMap((l) => l.body.map((b) => [l.id, b] as [string, Block]));
const toMidi = (n: string) => T.midi(T.parse(n));
const sound = (p: Phrase, what: string) => {
  expect(p.length, what).toBeGreaterThan(0);
  for (const e of p) {
    expect(Number.isFinite(e.t), what).toBe(true);
    for (const m of e.m ?? []) expect(m >= 21 && m <= 108, `${what}: ${m}`).toBe(true);
  }
};

describe('band lessons', () => {
  it('every part has a few, in one id space with the rest of Learn', () => {
    expect(BAND_PARTS.map((p) => p.name)).toEqual(['SFX guitar', 'Lead guitar', 'Rhythm guitar', 'Keys', 'Drums', 'Bass', 'Vocals', 'Playing together']);
    for (const p of BAND_PARTS) expect(inPart(p.id).length, p.id).toBeGreaterThanOrEqual(4);
    expect(BAND_PARTS.reduce((n, p) => n + inPart(p.id).length, 0)).toBe(BAND.length);
    const ids = [...LESSONS, ...SONGCRAFT, ...BAND].map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('every part goes from zero to master class, in that order', () => {
    for (const p of BAND_PARTS) {
      const levels = inPart(p.id).map((l) => l.u);
      expect([...new Set(levels)], p.id).toEqual(BAND_LEVELS.map((_, i) => i));
      expect(levels, p.id).toEqual([...levels].sort());
      expect(levels.filter((u) => u === 3).length, p.id).toBeGreaterThanOrEqual(2);
    }
  });
  it('the filter keeps what a player needs, and nothing they would get stuck on', () => {
    expect(PLAYS.map((p) => p[0])).toEqual(BAND_PARTS.map((p) => p.id).filter((x) => x !== 'together'));
    for (const [p] of PLAYS) {
      const { music, craft, ear } = neededFor(p);
      const ids = music.map((l) => l.id);
      expect(ids).toEqual(LESSONS.map((l) => l.id).filter((x) => ids.includes(x)));
      for (const l of music) for (const q of l.pre ?? []) expect(ids, `${p}: ${l.id} builds on ${q}`).toContain(q);
      for (const l of inPart(p)) for (const b of l.body) if (typeof b === 'object' && 'uses' in b) for (const [ref] of b.uses) {
        const at = ref.split('@')[0];
        if (!at.startsWith('band-')) expect([...ids, ...craft.map((x) => x.id), ...ear.map((d) => `ear:${d.id}`)], `${p}: ${ref}`).toContain(at);
      }
      expect(music.length < LESSONS.length && craft.length < SONGCRAFT.length && ear.length > 0, p).toBe(true);
    }
    expect(neededFor('drums').music.map((l) => l.id)).not.toContain('modes');
    expect(neededFor('lead').music.map((l) => l.id)).toContain('modes');
  });
  it('every lesson links to music theory, says what to listen to and what to try, and every link leads to a real place', () => {
    for (const l of BAND) {
      const has = (k: string) => l.body.filter((b) => typeof b === 'object' && k in b).length;
      expect([has('uses'), has('listen'), has('try'), has('recap')], l.id).toEqual([1, 1, 1, 1]);
      const uses = l.body.flatMap((b) => (typeof b === 'object' && 'uses' in b ? b.uses : []));
      for (const [ref, why] of uses) {
        expect(placeOf(ref), `${l.id}: ${ref}`).not.toBeNull();
        expect(why.length, ref).toBeGreaterThan(5);
        expect(ref.split('@')[0]).not.toBe(l.id);
      }
      expect(new Set(uses.map((u) => u[0])).size, l.id).toBe(uses.length);
      for (const p of l.pre ?? []) expect(inPart(l.part).findIndex((x) => x.id === p), `${l.id} ${p}`).toSatisfy((n: number) => n >= 0 && n < inPart(l.part).indexOf(l));
      for (const b of l.body) if (typeof b === 'object' && 'try' in b) for (const x of b.tools ?? []) expect(TOOL_LABEL[x], x).toBeTruthy();
    }
    for (const l of inPart('lead')) expect(l.body.some((b) => typeof b === 'object' && 'uses' in b && b.uses.some((u) => placeOf(u[0])!.from === 'Music theory' || u[0].startsWith('song-'))), l.id).toBe(true);
  });
  it('a link goes to the exact heading, and a wrong one is refused', () => {
    expect(placeOf('modes@Making a mode stick')).toEqual({ from: 'Music theory', title: 'Modes: Making a mode stick', route: '/learn/lesson/modes?at=Making%20a%20mode%20stick' });
    expect(placeOf('ear:chords')!.route).toBe('/learn/ear?drill=chords');
    expect([placeOf('nope'), placeOf('modes@nope'), placeOf('ear:nope')]).toEqual([null, null, null]);
    expect(usedBy('triads').map((l) => l.part)).toContain('lead');
  });
  it('every example plays, and every bar over a click adds up to four beats', () => {
    for (const [id, b] of blocks) {
      if (typeof b !== 'object') continue;
      if ('tab' in b) {
        sound(tabPhrase(b), id);
        const strings = b.on === 'bass' ? 4 : 6;
        for (const bar of parseTab(b.tab)) {
          for (const n of bar.flatMap((x) => x.notes)) expect(n.string >= 1 && n.string <= strings && (n.fret ?? 0) <= 22, id).toBe(true);
          for (const x of bar) expect(new Set(x.notes.map((n) => n.string)).size, id).toBe(x.notes.length);
          expect(bar.reduce((s, x) => s + x.beats, 0), `${id}: ${b.tab}`).toBeCloseTo(4);
        }
      }
      if ('groove' in b) {
        sound(groovePhrase(b, toMidi), id);
        for (const r of Object.values(b.groove)) expect([r.length, /^[Xxo.]+$/.test(r)], `${id}: ${r}`).toEqual([grooveLength(b), true]);
        if (b.bass) expect(b.bass.split(' ').length, id).toBe(grooveLength(b));
        expect(grooveLength(b) % (b.row ?? 16), id).toBe(0);
      }
      if ('hear' in b) for (const h of b.hear) (expect(h[0].length, h[0]).toBeLessThan(35), sound(hearPhrase(h[1], h[2]), h[0]), / to /.test(h[0]) && expect(clipChords(h[0], h[1])?.named, h[0]).toBe(true));
      if ('st' in b) {
        sound(staffPhrase(b.st, b.step), id);
        expect(staffSvg({ items: parseLine(b.st) }, { ink: '#111', line: '#999', hit: '#f00' }).xml).not.toMatch(/NaN|undefined/);
      }
      if ('kb' in b) T.notesOf(T.parse(b.kb[0]), b.kb[1].split(' '));
    }
  });
  it('questions have one marked answer, a reason, and point at a heading that is there', () => {
    for (const l of BAND) {
      expect(l.quiz.length, l.id).toBeGreaterThanOrEqual(2);
      const heads = l.body.flatMap((b) => (typeof b === 'object' && 'h' in b ? [b.h] : []));
      expect(new Set(heads).size, l.id).toBe(heads.length);
      for (const q of lessonQuestions(l)) {
        expect(new Set(q[1]).size, q[0]).toBe(q[1].length);
        expect(q[1][q[2]] && q[3], q[0]).toBeTruthy();
        if (q[5]) expect(heads, `${l.id}: ${q[5]}`).toContain(q[5]);
      }
      for (const b of l.body) if (typeof b === 'string') expect(plain(b)).not.toMatch(/<\/?\w+>|&\w+;/);
    }
  });
  it('the practice solo lands where the lesson says it does', () => {
    const tabs = BAND.find((l) => l.id === 'band-lead-method')!.body.flatMap((b) => (typeof b === 'object' && 'tab' in b ? [b.tab] : []));
    expect(tabs.flatMap((x) => [...x.matchAll(/v:h=(\w)/g)].map((m) => m[1]))).toEqual(['C', 'A', 'E', 'D', 'A', 'A', 'G', 'B']);
  });
  it('named notes in tabs are the notes that sound', () => {
    for (const [id, b] of blocks) {
      if (typeof b !== 'object' || !('tab' in b)) continue;
      const ev = tabPhrase({ ...b, echo: undefined, beat: undefined });
      parseTab(b.tab).flat().forEach((x, i) => {
        if (x.notes.length !== 1 || !/^[A-G][♯♭]?$/.test(x.label ?? '')) return;
        expect(T.pc(T.parse(x.label!.replace('♯', '#').replace('♭', 'b'))), `${id} ${x.label}`).toBe(ev.find((e) => e.i === i)!.m![0] % 12);
      });
    }
  });
});

describe('tab and grooves', () => {
  it('reads bends, mutes, rests and labels, and refuses nonsense', () => {
    expect(parseTab('2/8b:q=up_here r | 6/x+5/3')).toEqual([[{ notes: [{ string: 2, fret: 8, mark: 'b' }], beats: 1, label: 'up here' }, { notes: [], beats: 0.5 }], [{ notes: [{ string: 6, fret: null }, { string: 5, fret: 3 }], beats: 0.5 }]]);
    expect(tabPhrase({ tab: '2/8b:q' })[0]).toMatchObject({ m: [69], from: -2 });
    expect(tabPhrase({ tab: '6/x+5/x' })[0]).toMatchObject({ dead: true, i: 0 });
    expect(() => parseTab('9')).toThrow();
    expect(() => parseTab('1/2:zz')).toThrow();
  });
  it('tunings, harmonics, taps and pre-bends sound where they should', () => {
    const at = (tab: string, on?: 'openg' | 'dadgad' | 'dropd') => tabPhrase({ tab, on })[0];
    expect(at('5/0+4/0+3/0+2/0+1/0', 'openg').m).toEqual([43, 50, 55, 59, 62]);
    expect(at('1/0', 'dadgad').m).toEqual([62]);
    expect(at('6/0', 'dropd').m).toEqual([38]);
    expect([at('6/12o').m, at('6/7o').m, at('6/5o').m]).toEqual([[52], [59], [64]]);
    expect(at('2/8d')).toMatchObject({ m: [67], from: 2 });
    expect(at('2/8w')).toMatchObject({ m: [70], from: -3 });
    expect(at('1/12t').m).toEqual([76]);
  });
  it('a dotted eighth delay lands three sixteenths later, quieter, and is not a step of its own', () => {
    const p = tabPhrase({ tab: '1/0', step: 0.4, echo: [0.75, 2, 0.5] });
    expect(p.map((e) => [Number(e.t.toFixed(3)), e.vel, e.i])).toEqual([[0, 0.8, 0], [0.3, 0.4, undefined], [0.6, 0.2, undefined]]);
  });
  it('a ghost note is much quieter than a backbeat, and a bass note rings until the next', () => {
    const p = groovePhrase({ groove: { snare: 'Xo..' }, bass: 'E1 . . G1', step: 0.1, loop: 1 }, toMidi);
    const [loud, ghost] = p.filter((e) => e.drum).map((e) => e.vel!);
    expect(loud).toBeGreaterThan(ghost * 3);
    expect(p.find((e) => e.m?.length)!.dur).toBeCloseTo(0.27);
  });
});

describe('the rest of Learn knows them', () => {
  it('search finds them, and a miss comes back in the daily review', () => {
    expect(searchLearn('Rosanna').some((h) => h.route === '/learn/lesson/band-drums-ghosts')).toBe(true);
    const s = freshStudio();
    const l = BAND[0];
    finishLesson(s, l, new Map(l.quiz.map((_, i) => [i, true])));
    expect(s.done[l.id]).toBe(1);
    expect(isKnown(Plan.key(l.id, l.quiz[0][0]))).toBe(true);
  });
});
