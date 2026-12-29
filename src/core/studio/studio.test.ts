import { describe, expect, it } from 'vitest';
import { GLOSSARY, LESSONS, lessonQuestions, linkTo, plain, rich, TIPS, UNITS, type Block } from './content';
import { answerPhrase, DRILLS, makeQuestion, questionPhrase, questionStaff, whyRight, whyWrong } from './drills';
import { arpeggiate, clipChords, hearPhrase, parseLine, phraseOf, staffPhrase, type Phrase } from './phrase';
import { Plan, type ReviewMap } from './plan';
import { staffSvg } from './staff';
import { plainSymbol, T } from './theory';
import { parseChord } from '../music/theory';

const C = { ink: '#111111', line: '#999999', hit: '#ff0000' };
const sound = (p: Phrase) => {
  expect(p.length).toBeGreaterThan(0);
  for (const e of p) {
    expect(Number.isFinite(e.t)).toBe(true);
    for (const m of e.m ?? []) expect(m >= 21 && m <= 108, `midi ${m}`).toBe(true);
  }
};
const drawn = (xml: string) => expect(xml).not.toMatch(/NaN|undefined|class=|Infinity/);

describe('theory', () => {
  it('names what is played', () => {
    expect(T.detect([60, 64, 67])!.title).toBe('C');
    expect(T.detect([52, 60, 67])!.title).toBe('C/E');
    expect(T.detect([60, 63, 67, 70])!.title).toBe('Cm7');
    expect(T.detect([60, 67])!.title).toBe('Perfect 5th');
    expect(T.detect([])).toBeNull();
  });
  it('every chord type on every root is a chord the song side can read', () => {
    for (let pc = 0; pc < 12; pc++)
      for (const q of T.CHORDS) {
        const sym = plainSymbol(T.symbol(T.bestRoot(pc, q.degs), q.id));
        expect(parseChord(sym), sym).not.toBeNull();
      }
  });
});

describe('lessons', () => {
  const blocks = LESSONS.flatMap((l) => l.body.map((b) => [l.id, b] as [string, Block]));
  it('are all here', () => {
    expect([LESSONS.length, LESSONS.reduce((n, l) => n + l.quiz.length, 0), GLOSSARY.length, TIPS.length, UNITS.length]).toEqual([44, 132, 85, 56, 7]);
  });
  it('every example can be drawn and played', () => {
    for (const [, b] of blocks) {
      if (typeof b === 'string') continue;
      if ('st' in b) {
        sound(staffPhrase(b.st, b.step, !!b.beat));
        drawn(staffSvg({ ...b, items: parseLine(b.st) }, C, 0).xml);
      }
      if ('hear' in b) for (const h of b.hear) sound(hearPhrase(h[1], h[2]));
      if ('ex' in b && b.ex.hear) sound(hearPhrase(b.ex.hear[1], b.ex.hear[2]));
      if ('kb' in b) T.notesOf(T.parse(b.kb[0]), b.kb[1].split(' '));
      if ('task' in b) (b.task.seq ?? b.task.set)!.split(' ').forEach(T.parse);
    }
    for (const t of TIPS) if (t[3]) sound(hearPhrase(t[3][1], t[3][2]));
  });
  it('every link and "go back to" leads somewhere', () => {
    const ids = new Set(LESSONS.map((l) => l.id));
    for (const l of LESSONS) {
      const heads = l.body.flatMap((b) => (typeof b === 'object' && 'h' in b ? [b.h] : [])).concat('Worked example', 'Common mistake', 'Words you’ll meet', 'In short');
      for (const q of lessonQuestions(l)) if (q[5]) expect(heads, `${l.id}: ${q[5]}`).toContain(q[5]);
      for (const p of l.pre ?? []) expect(ids.has(p)).toBe(true);
    }
    const links = blocks.flatMap(([, b]) => (typeof b === 'object' && 'go' in b ? b.go.map((g) => g[0]) : [])).concat(TIPS.flatMap((t) => (t[4] ? [t[4][0]] : [])));
    for (const h of links) {
      const to = linkTo(h);
      const lesson = /lesson\/(.+)/.exec(to)?.[1];
      if (lesson) expect(ids.has(lesson), h).toBe(true);
      const drill = /drill=(.+)/.exec(to)?.[1];
      if (drill) expect(DRILLS.some((d) => d.id === drill), h).toBe(true);
    }
    for (const g of GLOSSARY) expect(ids.has(g[2])).toBe(true);
  });
  it('turns bold and italic into styled text', () => {
    expect(rich('a <b>b</b> &amp; <em>c</em>')).toEqual([{ text: 'a ' }, { text: 'b', bold: true }, { text: ' & ' }, { text: 'c', italic: true }]);
    for (const [, b] of blocks) if (typeof b === 'string') expect(plain(b)).not.toMatch(/<\/?\w+>|&\w+;/);
  });
});

describe('ear training', () => {
  it('all nine exercises ask, play, draw and explain at every level', () => {
    expect(DRILLS).toHaveLength(9);
    for (const d of DRILLS)
      d.levels.forEach((_, l) => {
        for (const dir of ['up', 'down', 'both', 'mix'] as const) {
          const q = makeQuestion(d.id, l, { dir });
          sound(questionPhrase(q));
          drawn(staffSvg(questionStaff(q), C).xml);
          for (const it of q.items) {
            if (it.id !== q.it.id) expect(whyWrong(q, it)).not.toMatch(/undefined|NaN/);
            if (!d.paper) sound(answerPhrase(q, it));
          }
          if (q.items.length) expect(whyRight(q)).not.toMatch(/undefined|NaN/);
        }
      });
  });
  it('the daily review can ask one chosen thing', () => {
    expect(makeQuestion('chords', 2, { item: 'dim7' }).it.id).toBe('dim7');
  });
});

describe('daily review', () => {
  it('waits 1, 3, 7, 16 then 35 days, and starts over after a miss', () => {
    const rev: ReviewMap = {};
    Plan.miss(rev, 'k', 100);
    const waits = [];
    for (let i = 0; i < 6; i++) {
      Plan.hit(rev, 'k', 100);
      waits.push(rev.k.due - 100);
    }
    expect(waits).toEqual([1, 3, 7, 16, 35, 35]);
    Plan.miss(rev, 'k', 101);
    expect(rev.k).toMatchObject({ b: 0, due: 101 });
  });
});

describe('notes you can press', () => {
  const st = 'C4+E4+G4:w=C C#4+E4+G4+Bb4:h=C♯°7 | r:q D4:e E4:e ||';
  const pic = staffSvg({ items: parseLine(st) }, C, 1);
  it('every mark carries its own colour, since a phone does not hand one down through a group', () => {
    for (const [mark] of pic.xml.matchAll(/<(?:path|circle|text) [^>]*>/g)) expect(mark, mark.slice(0, 80)).toMatch(/ fill="(?!undefined)[^"]+"/);
  });
  it('the sounding chord is drawn in the highlight colour, the rest in ink', () => {
    const groups = [...pic.xml.matchAll(/<g>(.*?)<\/g>/g)].map((m) => m[1]);
    expect(groups[1]).toContain(`fill="${C.hit}"`);
    expect(groups[0]).not.toContain(C.hit);
  });
  it('knows where each chord and note is, in order, and leaves out bars and rests', () => {
    expect(pic.spots.map((s) => s.i)).toEqual([0, 1, 4, 5]);
    for (const [k, s] of pic.spots.entries()) {
      expect(s.to).toBeGreaterThan(s.from);
      expect(s.from).toBeGreaterThanOrEqual(k ? pic.spots[k - 1].to : 0);
      expect(s.to).toBeLessThanOrEqual(pic.width);
    }
  });
  it('an arpeggio climbs through each chord, then moves on', () => {
    const p = arpeggiate(phraseOf(['G4+C4+E4'.split('+'), ['D4', 'F4', 'A4']], { step: 0.5 }));
    expect(p.map((e) => e.m)).toEqual([[60], [64], [67], [62], [65], [69]]);
    expect(p.map((e) => e.i)).toEqual([0, 0, 0, 1, 1, 1]);
    for (let k = 1; k < p.length; k++) expect(p[k].t).toBeGreaterThan(p[k - 1].t);
    // the first chord has stopped by the time the second is under way
    for (const e of p.slice(0, 3)) expect(e.t + e.dur!).toBeLessThanOrEqual(p[3].t + 0.1);
  });
  it('over a click, an arpeggio stays in time; melodies are untouched', () => {
    const beat = staffPhrase('C4+E4+G4:q D4+F4+A4:q', 0.5, true);
    expect(arpeggiate(beat, true).filter((e) => e.i === 2 || e.i === 1)[0].t).toBe(0.5);
    expect(arpeggiate(beat, true).filter((e) => e.drum)).toEqual(beat.filter((e) => e.drum));
    const tune = hearPhrase('C4 D4 r E4');
    expect(arpeggiate(tune)).toEqual(tune);
  });
  it('names the chords of an example from its label, or by their notes', () => {
    const names = (l: string, s: string) => clipChords(l, s)?.chords.map((c) => c.name);
    expect(names('B♭  E°7  F  B♭', 'Bb3+D4+F4 Bb3+Db4+E4+G4 A3+C4+F4 Bb3+D4+F4')).toEqual(['B♭', 'E°7', 'F', 'B♭']);
    expect(names('F7, then home to B♭', 'F3+A3+C4+Eb4 Bb2+F3+Bb3+D4')).toEqual(['F7', 'B♭']);
    expect(clipChords('Rock: I V IV', 'C3+E3 G3+B3 F3+A3')).toMatchObject({ lead: 'Rock', named: true });
    expect(names('Hear both', 'E4+G#4+B4 E4+G4+B4')).toEqual(['E G♯ B', 'E G B']);
    expect(clipChords('C major', 'C4+E4+G4')).toBeNull();
    expect(clipChords('A blues lick', 'A4 G4')).toBeNull();
    expect(clipChords('Straight', 'drum:straight')).toBeNull();
  });
  it('every lesson example has a name and notes for each chord', () => {
    for (const [, b] of LESSONS.flatMap((l) => l.body.map((x) => [l.id, x] as [string, Block]))) {
      if (typeof b === 'string') continue;
      for (const h of 'hear' in b ? b.hear : 'ex' in b && b.ex.hear ? [b.ex.hear] : [])
        for (const c of clipChords(h[0], h[1])?.chords ?? []) {
          expect(c.name).toBeTruthy();
          expect(c.notes.length).toBeGreaterThan(1);
        }
    }
  });
});
