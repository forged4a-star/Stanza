import { describe, expect, it } from 'vitest';
import { LESSONS, lessonQuestions, linkTo, TIPS } from './content';
import { DRILLS, makeQuestion } from './drills';
import { Plan } from './plan';
import { freshStudio } from './progress';
import { answerReview, askKey, currentKey, finishLesson, isKnown, missEar, missLesson, reviewPlan, startReview, tomorrow } from './review';

const day = Plan.day();
const L = LESSONS[1];

describe('the daily review', () => {
  it('has nothing to ask a new person', () => {
    expect(reviewPlan(freshStudio()).keys).toEqual([]);
    expect(startReview(freshStudio())).toBeNull();
  });
  it('asks what was missed, in a lesson or by ear, first', () => {
    const s = freshStudio();
    missLesson(s, L.id, L.quiz[0]);
    missEar(s, 'intervals', 'P5', 0);
    const p = reviewPlan(s);
    expect(p.due).toBe(2);
    expect(p.keys.map((k) => k[0]).sort()).toEqual(['e', 'q']);
    for (const k of p.keys) {
      const q = askKey(k, s)!;
      if ('ear' in q) expect(q.ear.it.id).toBe('P5');
      else expect([q.lesson.id, q.quiz[1][q.quiz[2]]]).toEqual([L.id, L.quiz[0][1][L.quiz[0][2]]]);
    }
  });
  it('a miss is asked once more today and again tomorrow; a hit waits longer', () => {
    const s = freshStudio();
    missLesson(s, L.id, L.quiz[0]);
    missLesson(s, L.id, L.quiz[1]);
    const x = startReview(s)!;
    const [a, b] = x.keys;
    answerReview(x, s, false);
    answerReview(x, s, true);
    expect(currentKey(x)).toBe(a);
    expect(Object.keys(s.revs)).toHaveLength(0);
    answerReview(x, s, true);
    expect(currentKey(x)).toBeNull();
    expect(x.res).toEqual([false, true]);
    expect(s.rev[a]).toMatchObject({ b: 0, due: day + 1 });
    expect(s.rev[b].due).toBe(day + 1);
    expect(s.rev[b].b).toBe(1);
    expect(Object.keys(s.revs)).toHaveLength(1);
    expect(tomorrow(s)).toBe(2);
    expect(Object.values(s.days)[0]).toBe(2);
  });
  it('skips questions that no longer exist', () => {
    const s = freshStudio();
    s.rev['q:gone:abc'] = { b: 0, due: 0, t: 0 };
    s.rev['e:intervals:nope'] = { b: 0, due: 0, t: 0 };
    expect(reviewPlan(s).keys).toEqual([]);
    expect(isKnown('e:nodrill:x')).toBe(false);
  });
  it('keeps the options of a shuffled question matched to their explanations', () => {
    for (const q of LESSONS.slice(0, 12).flatMap((l) => l.quiz.map((q) => [l, q] as const))) {
      const s = freshStudio();
      missLesson(s, q[0].id, q[1]);
      const got = askKey(Object.keys(s.rev)[0], s)!;
      if ('ear' in got) throw new Error('lesson expected');
      got.quiz[1].forEach((o, i) => expect(got.quiz[4]?.[i] ?? '').toBe(q[1][4]?.[q[1][1].indexOf(o)] ?? ''));
    }
  });
});

describe('lessons', () => {
  it('finish only when every answer is right, and remember the best score', () => {
    const s = freshStudio();
    expect(finishLesson(s, L, new Map(L.quiz.map((_, i) => [i, i > 0])))).toEqual([0]);
    expect(s.done[L.id]).toBeUndefined();
    expect(s.quiz[L.id]).toBe(L.quiz.length - 1);
    expect(finishLesson(s, L, new Map(L.quiz.map((_, i) => [i, true])))).toEqual([]);
    expect(s.done[L.id]).toBe(1);
  });
  it('every link in a lesson or tip leads to a page that exists', () => {
    const links = [...LESSONS.flatMap((l) => l.body.flatMap((b) => (typeof b === 'object' && 'go' in b ? b.go.map((g) => g[0]) : []))), ...TIPS.flatMap((t) => (t[4] ? [t[4][0]] : []))];
    for (const h of links) {
      const to = linkTo(h);
      expect(to).toMatch(/^\/(learn|play)/);
      const drill = /drill=(.+)/.exec(to)?.[1];
      if (drill) expect(DRILLS.some((d) => d.id === drill)).toBe(true);
      const lesson = /lesson\/(.+)/.exec(to)?.[1];
      if (lesson) expect(LESSONS.some((l) => l.id === lesson)).toBe(true);
    }
    expect(LESSONS.every((l) => lessonQuestions(l).length > 0)).toBe(true);
  });
  it('every exercise makes a question at every level', () => {
    for (const d of DRILLS) d.levels.forEach((_, l) => expect(makeQuestion(d.id, l).drill.id).toBe(d.id));
  });
});
