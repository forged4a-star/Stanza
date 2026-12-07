/**
 * How lyrics look and move in a video: five looks, five entrances, five word
 * accents, and the one rule every renderer uses to lay a line out (centred
 * rows inside 80 px margins, a too-wide word shrinking to at most 60%).
 * Everything here is a pure function of time, so the preview, the PC export
 * and the phone export all draw the same thing.
 */
import type { Effects } from './intensity';
import { HEIGHT, WIDTH, type Accent, type Entrance, type LookId } from './types';

export interface Look {
  id: LookId;
  name: string;
  font: 'Inter' | 'Lora' | 'Caveat' | 'JetBrainsMono' | 'SpaceGrotesk';
  /** px at 1080 wide */
  size: number;
  colour: string;
  accentColour: string;
  shadow: boolean;
  /** 0..1 down the frame: where the line's middle sits */
  y: number;
  entrance: Entrance;
}

export const LOOKS: Record<LookId, Look> = {
  bold: { id: 'bold', name: 'Bold', font: 'Inter', size: 72, colour: '#FFFFFF', accentColour: '#FFD23F', shadow: true, y: 0.62, entrance: 'pop' },
  clean: { id: 'clean', name: 'Clean', font: 'SpaceGrotesk', size: 64, colour: '#FFFFFF', accentColour: '#7AD7FF', shadow: true, y: 0.5, entrance: 'fade' },
  hand: { id: 'hand', name: 'Handwritten', font: 'Caveat', size: 84, colour: '#FFF4E0', accentColour: '#FF9F6B', shadow: true, y: 0.58, entrance: 'slide' },
  mono: { id: 'mono', name: 'Typewriter', font: 'JetBrainsMono', size: 56, colour: '#E8E8E8', accentColour: '#FF4D6D', shadow: false, y: 0.7, entrance: 'type' },
  big: { id: 'big', name: 'Big and centred', font: 'Lora', size: 80, colour: '#FFFFFF', accentColour: '#FFD23F', shadow: true, y: 0.5, entrance: 'bounce' },
};

export interface WordDraw {
  /** index into RenderPlan.lines, and the word within it */
  line: number;
  word: number;
  /** offset from the word's laid-out place, px */
  dx: number;
  dy: number;
  scale: number;
  alpha: number;
  /** degrees */
  rot: number;
  colour: string;
  /** 0..1 */
  glow: number;
  weight: 1 | 2 | 3;
}

const ENTRANCE_S = 0.18;
const LEAD_IN = 0.15;
const LINGER = 0.25;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (v: number) => 1 - (1 - v) * (1 - v);

/**
 * One word at time t, or null when it is not on screen. `dimmed` is set by
 * the caller while another word in the same line has the "alone" accent.
 */
export function wordState(args: {
  t: number;
  start: number;
  end: number;
  lineStart: number;
  lineEnd: number;
  entrance: Entrance;
  accent?: Accent;
  fx: Effects;
  look: Look;
  wordIndex: number;
  dimmed?: boolean;
}): Omit<WordDraw, 'line' | 'word'> | null {
  const { t, start, end, lineStart, lineEnd, entrance, accent, fx, look } = args;
  if (t < start || t < lineStart - LEAD_IN || t > lineEnd + LINGER) return null;
  const e = clamp01((t - start) / ENTRANCE_S);
  let scale = 1;
  let dy = 0;
  let alpha = 1;
  switch (entrance) {
    case 'pop':
      scale = e < 0.5 ? 0.6 + (1.08 - 0.6) * (e / 0.5) : 1.08 + (1 - 1.08) * ((e - 0.5) / 0.5);
      break;
    case 'slide':
      dy = 40 * (1 - easeOut(e));
      alpha = clamp01(e * 2);
      break;
    case 'type':
      alpha = 1;
      break;
    case 'fade':
      alpha = e;
      break;
    case 'bounce':
      dy = -30 * (1 - e) * Math.cos(e * 3 * Math.PI);
      break;
  }
  // leaving: the whole line fades out together after it ends
  if (t > lineEnd) alpha *= clamp01(1 - (t - lineEnd) / LINGER);

  let rot = 0;
  let glow = 0;
  let colour = look.colour;
  const sung = t >= start && t <= end;
  if (accent && sung) {
    const a = end > start ? (t - start) / (end - start) : 1;
    if (accent === 'grow') scale *= 1 + 0.35 * Math.sin(Math.PI * clamp01(a));
    if (accent === 'shake') rot = 4 * Math.sin(2 * Math.PI * 12 * (t - start));
    if (accent === 'glow') glow = 1;
    if (accent === 'flash') colour = look.accentColour;
  }
  if (args.dimmed) alpha *= 0.15;
  scale *= fx.textScale;
  return { dx: 0, dy, scale, alpha, rot, colour, glow, weight: fx.textWeight };
}

export interface Placed {
  /** left edge and vertical centre, px, at full size */
  x: number;
  y: number;
  width: number;
  /** font size this word is drawn at (smaller than the look's only when a word is too wide) */
  size: number;
  row: number;
}

export const MARGIN = 80;
const MIN_SHRINK = 0.6;
/** word gap as a multiple of the font's space */
export const WORD_GAP = 1.4;

/**
 * Lay a line out: words left to right in centred rows, wrapping inside the
 * margins; rows stacked around the look's height. A word wider than a whole
 * row shrinks (down to 60%). Renderers pass their own text measurer.
 */
export function layoutLine(words: string[], measure: (w: string, size: number) => number, look: Look, frameWidth = WIDTH): Placed[] {
  const usable = frameWidth - MARGIN * 2;
  // a wider gap than a plain space: words grow and wobble when they animate, and must still read as separate words
  const space = (measure(' ', look.size) || look.size * 0.3) * WORD_GAP;
  const sized = words.map((w) => {
    let size = look.size;
    let width = measure(w, size);
    if (width > usable) {
      size = Math.max(look.size * MIN_SHRINK, (size * usable) / width);
      width = Math.min(usable, measure(w, size));
    }
    return { w, size, width };
  });
  const rows: number[][] = [];
  let row: number[] = [];
  let used = 0;
  sized.forEach((s, i) => {
    const add = row.length ? space + s.width : s.width;
    if (row.length && used + add > usable) {
      rows.push(row);
      row = [];
      used = 0;
    }
    used += row.length ? space + s.width : s.width;
    row.push(i);
  });
  if (row.length) rows.push(row);

  const gap = look.size * 1.25;
  const centre = look.y * HEIGHT;
  const out: Placed[] = new Array(words.length);
  rows.forEach((r, ri) => {
    const total = r.reduce((n, i, k) => n + sized[i].width + (k ? space : 0), 0);
    let x = MARGIN + (usable - total) / 2;
    const y = centre + (ri - (rows.length - 1) / 2) * gap;
    for (const i of r) {
      out[i] = { x: Math.max(MARGIN, x), y, width: sized[i].width, size: sized[i].size, row: ri };
      x += sized[i].width + space;
    }
  });
  return out;
}

/**
 * Words that grow (accents, high intensity) would cover their neighbours.
 * Given each word's current scale, this returns a sideways shift per word so
 * every row stays centred and no word overlaps the next. Words are drawn
 * scaled about their own centre at x + width/2 + dx.
 */
export function reflow(placed: Placed[], scales: number[]): number[] {
  const dx = new Array(placed.length).fill(0);
  const rows = new Map<number, number[]>();
  placed.forEach((p, i) => {
    if (!p) return;
    if (!rows.has(p.row)) rows.set(p.row, []);
    rows.get(p.row)!.push(i);
  });
  for (const idx of rows.values()) {
    idx.sort((a, b) => placed[a].x - placed[b].x);
    const first = placed[idx[0]];
    const last = placed[idx[idx.length - 1]];
    const centre = (first.x + last.x + last.width) / 2;
    const gaps = idx.slice(1).map((j, k) => placed[j].x - (placed[idx[k]].x + placed[idx[k]].width));
    const widths = idx.map((i) => placed[i].width * Math.max(0, scales[i] ?? 1));
    const total = widths.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0);
    let left = centre - total / 2;
    idx.forEach((i, k) => {
      const s = Math.max(0, scales[i] ?? 1);
      dx[i] = left - placed[i].x - (placed[i].width * (1 - s)) / 2;
      left += widths[k] + (gaps[k] ?? 0);
    });
  }
  return dx;
}
