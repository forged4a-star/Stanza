import { describe, expect, it } from 'vitest';
import { GLOSSARY, LESSONS, lessonQuestions, linkTo, plain, rich, TIPS, UNITS, type Block } from './content';
import { answerPhrase, DRILLS, makeQuestion, questionPhrase, questionStaff, whyRight, whyWrong } from './drills';
import { hearPhrase, parseLine, staffPhrase, type Phrase } from './phrase';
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
