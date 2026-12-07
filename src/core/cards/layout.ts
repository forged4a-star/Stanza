/**
 * Lay a card out: the text box (canvas minus padding, credits band, quote
 * marks and label), lines wrapped word by word, the biggest size that fits
 * (or the writer's fixed size), cut with "…" when even the smallest size
 * cannot hold it all. Highlighted words, chords and credits come out as their
 * own runs so every renderer draws exactly the same thing.
 */
import { analyzeLine } from '../phonetics/line';
import { estimateWidth } from '../video/measure';
import { CARD_W, SHAPE_HEIGHT, type CardContent, type CardSpec, type FontId } from './spec';

export interface Run {
  text: string;
  /** left edge and baseline */
  x: number;
  y: number;
  width: number;
  size: number;
  emphasis: boolean;
  lineId: string;
  word: number;
}

export interface ChordMark {
  chord: string;
  x: number;
  y: number;
  size: number;
}

export interface CardLayout {
  width: number;
  height: number;
  box: { x: number; y: number; w: number; h: number };
  size: number;
  runs: Run[];
  chords: ChordMark[];
  rows: number;
  truncated: boolean;
  /** one line of credits (title · artist · handle · footer) */
  credits: { line?: Run };
  /** the section label above the text */
  label?: Run;
}

export const MIN_SIZE = 34;
const MAX_SIZE = 120;
const CREDITS_BAND = 90;
const CREDITS_SIZE = 30;
const QUOTE_SPACE = 110;
const LABEL_SPACE = 60;

const FONT_OF: Record<FontId, Parameters<typeof estimateWidth>[2]> = { sans: 'Inter', serif: 'Lora', display: 'Lora', hand: 'Caveat', mono: 'JetBrainsMono', grotesk: 'SpaceGrotesk', system: 'Inter' };

export type CardMeasurer = (text: string, size: number, font: FontId, weight: 1 | 2 | 3) => number;
let measurer: CardMeasurer | null = null;
const measured = new Map<string, number>();

/** Measure with the real fonts where the platform can (the browser's canvas); otherwise widths are estimated. */
export function setCardMeasurer(m: CardMeasurer | null): void {
  measurer = m;
  measured.clear();
}

/** Width of text on a card at a size, with the card's font, weight and letter spacing. */
export function textWidth(text: string, size: number, font: FontId, weight: 1 | 2 | 3, letterSpacing = 0): number {
  let w: number;
  if (measurer) {
    const k = `${font}|${weight}|${size}|${text}`;
    const hit = measured.get(k);
    if (hit !== undefined) w = hit;
    else {
      w = measurer(text, size, font, weight);
      if (measured.size > 20000) measured.clear();
      measured.set(k, w);
    }
  } else w = estimateWidth(text, size, FONT_OF[font], weight > 1);
  return w + letterSpacing * size * [...text].length;
}

function applyCase(s: string, c: CardSpec['text']['case']): string {
  if (c === 'upper') return s.toUpperCase();
  if (c === 'lower') return s.toLowerCase();
  if (c === 'title') return s.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  return s;
}

interface Piece {
  text: string;
  width: number;
  lineId: string;
  word: number;
  emphasis: boolean;
  chord?: string;
}

/** Map each chord (by syllable) to the index of the whitespace-separated word it falls in. */
function chordsByWord(text: string, chords: { syl: number; chord: string }[]): Map<number, string> {
  const out = new Map<number, string>();
  if (!chords.length) return out;
  const info = analyzeLine(text);
  // character offset where each whitespace word starts
  const starts: number[] = [];
  text.replace(/\S+/g, (m, off: number) => (starts.push(off), m));
  for (const c of chords) {
    const syl = info.syllables[Math.min(c.syl, info.syllables.length - 1)];
    if (!syl) continue;
    let idx = 0;
    for (let i = 0; i < starts.length; i++) if (starts[i] <= syl.start) idx = i;
    if (!out.has(idx)) out.set(idx, c.chord);
  }
  return out;
}

function boxFor(spec: CardSpec, content: CardContent, height: number) {
  const pad = spec.canvas.padding;
  const creditText = creditsText(spec, content);
  const band = creditText ? CREDITS_BAND : 0;
  let y = pad + (spec.credits.place === 'top' ? band : 0);
  let h = height - pad * 2 - band;
  if (spec.decor.sectionLabel && content.sectionLabel) {
    y += LABEL_SPACE;
    h -= LABEL_SPACE;
  }
  if (spec.decor.quotes) {
    y += QUOTE_SPACE;
    h -= QUOTE_SPACE;
  }
  return { x: pad, y, w: CARD_W - pad * 2, h: Math.max(80, h), creditText, band };
}

function creditsText(spec: CardSpec, c: CardContent): string {
  const parts = [spec.credits.title && c.title.trim(), spec.credits.artist && c.artist.trim(), spec.credits.handle && c.handle.trim(), spec.credits.footer.trim()].filter(Boolean) as string[];
  return parts.join(' · ');
}

export function layoutCard(spec: CardSpec, content: CardContent): CardLayout {
  const t = spec.text;
  const height = SHAPE_HEIGHT[spec.canvas.shape];
  const { x: bx, y: by, w: bw, h: bh, creditText } = boxFor(spec, content, height);
  const keys = new Set(content.highlights);
  const lines = content.lineIds.map((id) => content.lines.find((l) => l.id === id)).filter((l): l is NonNullable<typeof l> => !!l && !!l.text.trim());

  const piecesAt = (size: number): Piece[][] =>
    lines.map((l) => {
      const shown = applyCase(l.text, t.case).trim().split(/\s+/);
      const chords = t.chords ? chordsByWord(l.text.trim(), l.chords) : new Map<number, string>();
      const out: Piece[] = [];
      shown.forEach((w, wi) => {
        const emphasis = keys.has(`${l.id}:${wi}`);
        const width = textWidth(w, size, t.font, t.weight, t.letterSpacing);
        if (width <= bw) {
          out.push({ text: w, width, lineId: l.id, word: wi, emphasis, chord: chords.get(wi) });
          return;
        }
        // a word wider than the box: break it with hyphens
        let rest = w;
        let first = true;
        while (rest) {
          let n = rest.length;
          while (n > 1 && textWidth(rest.slice(0, n) + (n < rest.length ? '-' : ''), size, t.font, t.weight, t.letterSpacing) > bw) n--;
          const chunk = rest.slice(0, n) + (n < rest.length ? '-' : '');
          out.push({ text: chunk, width: textWidth(chunk, size, t.font, t.weight, t.letterSpacing), lineId: l.id, word: wi, emphasis, chord: first ? chords.get(wi) : undefined });
          rest = rest.slice(n);
          first = false;
        }
      });
      return out;
    });

  const wrap = (size: number) => {
    const space = textWidth(' ', size, t.font, t.weight, t.letterSpacing) || size * 0.28;
    const rows: Piece[][] = [];
    for (const line of piecesAt(size)) {
      let row: Piece[] = [];
      let used = 0;
      for (const p of line) {
        const add = row.length ? space + p.width : p.width;
        if (row.length && used + add > bw) {
          rows.push(row);
          row = [];
          used = 0;
        }
        used += row.length ? space + p.width : p.width;
        row.push(p);
      }
      if (row.length) rows.push(row);
    }
    return { rows, space };
  };
  const rowH = (size: number) => size * t.lineSpacing + (t.chords ? size * 0.55 : 0);

  let size = t.size === 'auto' ? MAX_SIZE : t.size;
  let { rows, space } = wrap(size);
  if (t.size === 'auto') {
    while (size > MIN_SIZE && rows.length * rowH(size) > bh) {
      size -= 2;
      ({ rows, space } = wrap(size));
    }
  }
  let truncated = false;
  const fits = Math.max(1, Math.floor((bh - size) / rowH(size)) + 1);
  if (rows.length > fits) {
    rows = rows.slice(0, fits);
    truncated = true;
  }

  // vertical placement: baseline of the first row
  const block = (rows.length - 1) * rowH(size) + size + (t.chords ? size * 0.55 : 0);
  const top = t.vertical === 'top' ? by : t.vertical === 'bottom' ? by + bh - block : by + (bh - block) / 2;
  const firstBase = top + (t.chords ? size * 0.55 : 0) + size;

  const runs: Run[] = [];
  const chords: CardLayout['chords'] = [];
  rows.forEach((row, ri) => {
    if (truncated && ri === rows.length - 1) {
      // mark the cut, keeping the row inside the box
      const last = row[row.length - 1];
      let text = last.text.replace(/[\s.,;:!?-]*$/, '') + '…';
      const others = row.slice(0, -1).reduce((n, p) => n + p.width + space, 0);
      while (text.length > 2 && others + textWidth(text, size, t.font, t.weight, t.letterSpacing) > bw) text = text.slice(0, -2) + '…';
      row[row.length - 1] = { ...last, text, width: textWidth(text, size, t.font, t.weight, t.letterSpacing) };
    }
    const w = row.reduce((n, p, k) => n + p.width + (k ? space : 0), 0);
    let x = t.align === 'left' ? bx : t.align === 'right' ? bx + bw - w : bx + (bw - w) / 2;
    const y = firstBase + ri * rowH(size);
    for (const p of row) {
      runs.push({ text: p.text, x, y, width: p.width, size, emphasis: p.emphasis, lineId: p.lineId, word: p.word });
      if (p.chord) chords.push({ chord: p.chord, x, y: y - size * 0.98, size: Math.round(size * 0.5) });
      x += p.width + space;
    }
  });

  const pad = spec.canvas.padding;
  let creditsLine: Run | undefined;
  if (creditText) {
    const cw = textWidth(creditText, CREDITS_SIZE, t.font === 'hand' ? 'sans' : t.font, 1);
    const cx = spec.credits.align === 'left' ? pad : spec.credits.align === 'right' ? CARD_W - pad - cw : (CARD_W - cw) / 2;
    const cy = spec.credits.place === 'top' ? pad + CREDITS_SIZE + 16 : height - pad - 12;
    creditsLine = { text: creditText, x: Math.max(pad, cx), y: cy, width: Math.min(cw, CARD_W - pad * 2), size: CREDITS_SIZE, emphasis: false, lineId: '', word: -1 };
  }
  let label: Run | undefined;
  if (spec.decor.sectionLabel && content.sectionLabel) {
    const text = content.sectionLabel.toUpperCase();
    const lw = textWidth(text, 28, 'sans', 2, 0.15);
    const lx = t.align === 'left' ? bx : t.align === 'right' ? bx + bw - lw : bx + (bw - lw) / 2;
    label = { text, x: lx, y: by - (spec.decor.quotes ? QUOTE_SPACE : 0) - 22, width: lw, size: 28, emphasis: false, lineId: '', word: -1 };
  }

  return { width: CARD_W, height, box: { x: bx, y: by, w: bw, h: bh }, size, runs, chords, rows: rows.length, truncated, credits: { line: creditsLine }, label };
}

/** Split the content into pages that each fit at a readable size (a carousel). */
export function paginate(spec: CardSpec, content: CardContent, minSize = 44): CardContent[] {
  const auto: CardSpec = { ...spec, text: { ...spec.text, size: 'auto' } };
  const pages: CardContent[] = [];
  let cur: string[] = [];
  const fitsWith = (ids: string[]) => {
    const l = layoutCard(auto, { ...content, lineIds: ids });
    return l.size >= minSize && !l.truncated;
  };
  for (const id of content.lineIds) {
    if (cur.length && !fitsWith([...cur, id])) {
      pages.push({ ...content, lineIds: cur });
      cur = [];
    }
    cur.push(id);
  }
  if (cur.length) pages.push({ ...content, lineIds: cur });
  return pages;
}
