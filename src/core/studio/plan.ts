/** What practice asks next: the daily review's spacing, and the ear trainer's choice of question. */
import { pickerImpl } from './pickerImpl';
import { planImpl } from './planImpl';

/** b: times right in a row, due: day number, t: when it changed, l: level */
export interface ReviewItem {
  b: number;
  due: number;
  t: number;
  l?: number;
}
export type ReviewMap = Record<string, ReviewItem>;

export const Plan = planImpl as unknown as {
  WAIT: number[];
  SIZE: number;
  day(d?: Date): number;
  key(lesson: string, question: string): string;
  miss(rev: ReviewMap, key: string, due: number, level?: number): void;
  hit(rev: ReviewMap, key: string, day: number): void;
  build(o: { rev: ReviewMap; day: number; known: (k: string) => boolean; weak?: string[]; seen?: string[]; size?: number; rand?: () => number }): { keys: string[]; due: number };
};

export interface Asked {
  id: string;
  ok: boolean;
  took?: string;
}
export const Picker = pickerImpl as unknown as {
  next<I extends { id: string }>(items: I[], stats: Record<string, [number, number]>, hist: Asked[], rand?: () => number): I;
};
