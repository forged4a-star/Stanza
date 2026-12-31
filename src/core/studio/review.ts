/** The daily review: what was missed in lessons and by ear, ten questions a day. */
import { LESSONS, lessonQuestions, type Lesson, type Quiz } from './content';
import { BAND } from './band';
import { SONGCRAFT, type CraftLesson } from './songcraft';
import { drillLevels, makeQuestion, type Question } from './drills';
import { Plan } from './plan';
import { dayKey, tally, type Studio } from './progress';

const QUESTIONS = new Map([...LESSONS, ...SONGCRAFT, ...BAND].flatMap((lesson) => lessonQuestions(lesson).map((q) => [Plan.key(lesson.id, q[0]), { lesson, q }] as const)));
const parse = (k: string) => {
  const [, drill, ...id] = k.split(':');
  return { drill, id: id.join(':') };
};

export const isKnown = (k: string): boolean => {
  if (k[0] === 'q') return QUESTIONS.has(k);
  const { drill, id } = parse(k);
  return drillLevels(drill, id).length > 0;
};

export const missLesson = (s: Studio, lesson: string, q: Quiz) => Plan.miss(s.rev, Plan.key(lesson, q[0]), Plan.day());
export const missEar = (s: Studio, drill: string, item: string, level: number) => Plan.miss(s.rev, `e:${drill}:${item}`, Plan.day(), level);
/** one more question answered today (keeps the streak) */
export const countToday = (s: Studio) => {
  const k = dayKey();
  s.days[k] = (s.days[k] ?? 0) + 1;
};

export function reviewPlan(s: Studio): { keys: string[]; due: number } {
  const weak: string[] = [];
  const seen: string[] = [];
  for (const [k, { lesson }] of QUESTIONS) if (s.done[lesson.id] || s.quiz[lesson.id] !== undefined) (s.done[lesson.id] ? seen : weak).push(k);
  for (const [d, items] of Object.entries(s.stats)) for (const [id, [r, n]] of Object.entries(items)) if (n > 0) (n >= 2 && r / n < 0.8 ? weak : seen).push(`e:${d}:${id}`);
  return Plan.build({ rev: s.rev, day: Plan.day(), known: isKnown, weak, seen });
}
export const reviewDone = (s: Studio) => !!s.revs[dayKey()];
export const reviewReady = (s: Studio) => !reviewDone(s) && reviewPlan(s).keys.length > 0;
/** how many will be waiting tomorrow */
export const tomorrow = (s: Studio) => Object.keys(s.rev).filter((k) => isKnown(k) && s.rev[k].due <= Plan.day() + 1).length;

export interface Review {
  keys: string[];
  due: number;
  /** first tries answered */
  i: number;
  res: boolean[];
  missed: string[];
  /** misses still to go over once more */
  again: string[];
  day: number;
}
export function startReview(s: Studio): Review | null {
  const p = reviewPlan(s);
  return p.keys.length ? { ...p, i: 0, res: [], missed: [], again: [], day: Plan.day() } : null;
}
/** null when it is over */
export const currentKey = (x: Review): string | null => (x.i < x.keys.length ? x.keys[x.i] : (x.again[0] ?? null));

/** Only the first try counts; a missed question is asked once more at the end. */
export function answerReview(x: Review, s: Studio, ok: boolean, level?: number) {
  const k = currentKey(x);
  if (!k) return;
  if (x.i < x.keys.length) {
    x.i++;
    x.res.push(ok);
    if (ok) Plan.hit(s.rev, k, Plan.day());
    else {
      Plan.miss(s.rev, k, Plan.day() + 1, level);
      x.again.push(k);
      x.missed.push(k);
    }
    if (k[0] === 'e') {
      const { drill, id } = parse(k);
      tally(s, drill, id, ok);
    }
    countToday(s);
  } else x.again.shift();
  if (!currentKey(x)) s.revs[dayKey()] = 1;
}

export type Asked = { lesson: Lesson | CraftLesson; quiz: Quiz } | { ear: Question };
/** The question behind a key. Lesson options come in a new order, so places can't be memorised. */
export function askKey(k: string, s: Studio): Asked | null {
  if (!isKnown(k)) return null;
  if (k[0] === 'q') {
    const { lesson, q } = QUESTIONS.get(k)!;
    const o = q[1].map((_, i) => [Math.random(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    return { lesson, quiz: [q[0], o.map((i) => q[1][i]), o.indexOf(q[2]), q[3], o.map((i) => q[4]?.[i] ?? ''), q[5], q[6]] };
  }
  const { drill, id } = parse(k);
  const can = drillLevels(drill, id);
  const want = s.rev[k]?.l ?? s.ear.level[drill];
  return { ear: makeQuestion(drill, can.includes(want) ? want : can[0], { item: id, dir: s.ear.dir }) };
}

/** After every question of a lesson's check: saves the best score; returns the questions that were missed. */
export function finishLesson(s: Studio, lesson: { id: string; quiz: Quiz[] }, answers: Map<number, boolean>): number[] {
  const miss = lesson.quiz.map((_, i) => i).filter((i) => !answers.get(i));
  s.quiz[lesson.id] = Math.max(s.quiz[lesson.id] ?? 0, lesson.quiz.length - miss.length);
  if (!miss.length) s.done[lesson.id] = 1;
  return miss;
}
