/** A Mix in progress, kept with the song it is about, and words typed in a drill. */
import type { Heart } from './coach';

export interface MixSession {
  lesson: string;
  /** what you wrote from; empty when you brought your own idea */
  prompt: string;
  heart: Heart | null;
  /** the kept copy of the first draft */
  raw: string | null;
  /** notes you have answered or chosen to leave */
  seen: string[];
  t: number;
  /** a song you already had, brought to the coach */
  taken?: 1;
  /** its way back was closed on the writing page; the coach is still behind the title */
  hid?: 1;
  done?: 1;
}
export interface MixData {
  sessions: Record<string, MixSession>;
  /** drill → what is in its boxes */
  boxes: Record<string, string[]>;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const texts = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : []);

/** Whatever was saved, made safe to use. */
export function cleanMix(raw: unknown): MixData {
  const r = isObj(raw) ? raw : {};
  const out: MixData = { sessions: {}, boxes: {} };
  for (const [id, x] of Object.entries(isObj(r.sessions) ? r.sessions : {})) {
    if (!isObj(x) || typeof x.lesson !== 'string') continue;
    const h = isObj(x.heart) && typeof x.heart.id === 'string' && typeof x.heart.text === 'string' ? { id: x.heart.id, text: x.heart.text } : null;
    out.sessions[id] = {
      lesson: x.lesson,
      prompt: typeof x.prompt === 'string' ? x.prompt : '',
      heart: h,
      raw: typeof x.raw === 'string' ? x.raw : null,
      seen: texts(x.seen),
      t: typeof x.t === 'number' ? x.t : 0,
      ...(x.taken ? { taken: 1 as const } : {}),
      ...(x.hid ? { hid: 1 as const } : {}),
      ...(x.done ? { done: 1 as const } : {}),
    };
  }
  for (const [id, x] of Object.entries(isObj(r.boxes) ? r.boxes : {})) if (Array.isArray(x)) out.boxes[id] = x.map((y) => (typeof y === 'string' ? y : ''));
  return out;
}

/** Under way: a song brought to the coach only counts once you chose its line. */
export const isOpen = (s: MixSession | undefined): s is MixSession => !!s && !s.done && !(s.taken && !s.heart);

/** Unfinished ones, the newest first. */
export const openMixes = (d: MixData, lesson: string): string[] =>
  Object.entries(d.sessions)
    .filter(([, s]) => s.lesson === lesson && isOpen(s))
    .sort((a, b) => b[1].t - a[1].t)
    .map(([id]) => id);
