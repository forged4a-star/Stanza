/** The lines around the record button. Pure numbers, on a 120 × 120 board. */

export const RAYS = 24;
const INNER = 31;
/** each line has its own small weight, so the ring never looks mechanical */
const weight = (i: number) => 0.72 + 0.28 * Math.abs(Math.sin(i * 2.399 + 1));

/** How far each line reaches at time t (seconds), for a loudness of 0..1. */
export function rayLengths(level: number, t: number): number[] {
  const lv = Math.max(0.06, Math.min(1, level));
  return Array.from({ length: RAYS }, (_, i) => {
    const a = (i / RAYS) * Math.PI * 2;
    const wave = 0.5 + 0.22 * Math.sin(a * 3 + t * 3.75) + 0.16 * Math.sin(a * 7 - t * 6) + 0.12 * Math.sin(i * 2.1 + t * 9.75);
    return 2.5 + 21 * lv * wave * weight(i);
  });
}

/** All the lines as one path. */
export function sunPath(level: number, t: number): string {
  return rayLengths(level, t)
    .map((len, i) => {
      const a = (i / RAYS) * Math.PI * 2;
      const at = (r: number) => `${(60 + r * Math.cos(a)).toFixed(2)} ${(60 + r * Math.sin(a)).toFixed(2)}`;
      return `M${at(INNER)}L${at(INNER + len)}`;
    })
    .join('');
}

/** Follow the voice: quick to rise, slower to fall. */
export const follow = (now: number, to: number) => now + (to - now) * (to > now ? 0.5 : 0.18);
