/** Engraved notation as SVG text, coloured for the theme. */
import type { StaffItem } from './phrase';
import { staffImpl } from './staffImpl';

export interface StaffColors {
  ink: string;
  line: string;
  hit: string;
}
export interface StaffOptions {
  clef?: 'treble' | 'bass' | 'grand';
  key?: number;
  time?: [number, number] | string;
  items: StaffItem[];
  min?: number;
  title?: string;
}

/** Where one chord or note sits across the staff, to press it or light it: from its accidentals to just past its heads. */
export interface StaffSpot {
  i: number;
  from: number;
  to: number;
}

/**
 * `hit` is the item sounding now.
 * Every mark names its own colour: Android draws a group without one in black, whatever is set above it.
 */
export function staffSvg(opts: StaffOptions, c: StaffColors, hit: number | null = null): { xml: string; width: number; height: number; title: string; spots: StaffSpot[] } {
  const raw: string = (staffImpl.svg as (o: StaffOptions) => string)(opts);
  const [, , , w, h] = /viewBox="(\S+) (\S+) (\S+) (\S+)"/.exec(raw)!.map(Number);
  const colored = (marks: string, ink: string) =>
    marks
      .replace(/class="ln"/g, `stroke="${ink}" stroke-width="1.3" fill="none"`)
      .replace(/class="sl"/g, `stroke="${c.line}" stroke-width="1" fill="none"`)
      .replace(/<text /g, `<text font-size="13" fill="${ink}" `)
      .replace(/<(path|circle) (?![^>]*fill=)/g, `<$1 fill="${ink}" `);
  const marks = [...raw.matchAll(/data-i="(\d+)" data-x="(\S+) ([^"]+)"/g)].map((m) => ({ i: Number(m[1]), from: Number(m[2]) - 6, right: Number(m[3]) + 8 }));
  const spots = marks.map(({ i, from, right }, k) => ({ i, from: Math.max(0, from), to: Math.min(right, w, marks[k + 1]?.from ?? w) }));
  const xml = colored(
    raw
      .replace(/<svg [^>]*viewBox="([^"]+)"[^>]*>/, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="$1">')
      .replace(/<g class="n [^"]*" data-i="(\d+)"[^>]*>(.*?)<\/g>/g, (_, i, inside) => `<g>${Number(i) === hit ? colored(inside, c.hit) : inside}</g>`),
    c.ink
  );
  return { xml, width: w, height: h, title: opts.title ?? 'Music staff', spots };
}
