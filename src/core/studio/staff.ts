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

/** `hit` is the item sounding now. */
export function staffSvg(opts: StaffOptions, c: StaffColors, hit: number | null = null): { xml: string; width: number; height: number; title: string } {
  const raw: string = (staffImpl.svg as (o: StaffOptions) => string)(opts);
  const [, , , w, h] = /viewBox="(\S+) (\S+) (\S+) (\S+)"/.exec(raw)!.map(Number);
  const xml = raw
    .replace(/<svg [^>]*viewBox="([^"]+)"[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="$1" fill="${c.ink}">`)
    .replace(/<g class="n [^"]*" data-i="(\d+)">/g, (_, i) => (Number(i) === hit ? `<g fill="${c.hit}">` : '<g>'))
    .replace(/class="ln"/g, `stroke="${c.ink}" stroke-width="1.3" fill="none"`)
    .replace(/class="sl"/g, `stroke="${c.line}" stroke-width="1" fill="none"`)
    .replace(/<text /g, `<text font-size="13" fill="${c.ink}" `);
  return { xml, width: w, height: h, title: opts.title ?? 'Music staff' };
}
