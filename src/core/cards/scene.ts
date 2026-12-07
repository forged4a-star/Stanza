/**
 * A laid-out card as a list of drawing operations, in paint order. Every
 * renderer (the on-screen preview, the phone's PNG export, the browser's
 * canvas export) just draws these, so they cannot disagree.
 */
import type { CardLayout } from './layout';
import type { CardContent, CardSpec, FontId, Pattern } from './spec';

export type Op =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill: string; rx?: number; opacity?: number; stroke?: string; strokeWidth?: number }
  | { kind: 'linear'; x: number; y: number; w: number; h: number; angle: number; stops: string[] }
  | { kind: 'radial'; cx: number; cy: number; r: number; stops: string[]; opacity?: number }
  | { kind: 'pattern'; pattern: Pattern; colour: string; x: number; y: number; w: number; h: number; scale: number }
  | { kind: 'image'; uri: string; x: number; y: number; w: number; h: number }
  | { kind: 'path'; d: string; stroke?: string; fill?: string; strokeWidth?: number; opacity?: number }
  | {
      kind: 'text';
      text: string;
      x: number;
      y: number;
      size: number;
      font: FontId;
      weight: 1 | 2 | 3;
      fill: string;
      letterSpacing: number;
      anchor: 'start' | 'middle' | 'end';
      effect?: { kind: 'shadow' | 'outline' | 'glow'; colour: string };
      italic?: boolean;
    };

/** append a two-digit alpha to a #rrggbb colour (leaves #rrggbbaa alone) */
const withAlpha = (c: string, a: number) => {
  const full = c.length === 4 ? '#' + [...c.slice(1)].map((x) => x + x).join('') : c.slice(0, 7);
  return full + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');
};

export function buildScene(spec: CardSpec, content: CardContent, layout: CardLayout, opts: { photoUri?: string | null; page?: { n: number; of: number } } = {}): Op[] {
  void content;
  const W = layout.width;
  const H = layout.height;
  const bg = spec.background;
  const t = spec.text;
  const pad = spec.canvas.padding;
  const ops: Op[] = [];

  // ---- background
  if (bg.kind === 'photo' && opts.photoUri) {
    ops.push({ kind: 'image', uri: opts.photoUri, x: 0, y: 0, w: W, h: H });
    if (bg.dim > 0) ops.push({ kind: 'rect', x: 0, y: 0, w: W, h: H, fill: '#000000', opacity: bg.dim });
    if (bg.tint) ops.push({ kind: 'rect', x: 0, y: 0, w: W, h: H, fill: bg.tint, opacity: 0.35 });
  } else if (bg.kind === 'linear') {
    ops.push({ kind: 'linear', x: 0, y: 0, w: W, h: H, angle: bg.angle, stops: bg.stops });
  } else if (bg.kind === 'radial') {
    ops.push({ kind: 'rect', x: 0, y: 0, w: W, h: H, fill: bg.stops[bg.stops.length - 1] });
    ops.push({ kind: 'radial', cx: W / 2, cy: H * 0.42, r: Math.max(W, H) * 0.75, stops: bg.stops });
  } else {
    ops.push({ kind: 'rect', x: 0, y: 0, w: W, h: H, fill: bg.base });
    if (bg.kind === 'pattern') ops.push({ kind: 'pattern', pattern: bg.pattern, colour: bg.patternColour, x: 0, y: 0, w: W, h: H, scale: 1 });
  }
  if (bg.grain > 0) ops.push({ kind: 'pattern', pattern: 'dots', colour: withAlpha('#808080', 0.12 + bg.grain * 0.25), x: 0, y: 0, w: W, h: H, scale: 0.18 });
  if (bg.vignette > 0) ops.push({ kind: 'radial', cx: W / 2, cy: H / 2, r: Math.hypot(W, H) * 0.62, stops: ['#00000000', '#00000000', withAlpha('#000000', bg.vignette * 0.75)] });

  // ---- frame
  const fc = spec.decor.frameColour;
  const inset = Math.max(28, pad * 0.45);
  if (spec.decor.frame === 'thin') ops.push({ kind: 'rect', x: inset, y: inset, w: W - inset * 2, h: H - inset * 2, fill: 'none', stroke: fc, strokeWidth: 3 });
  if (spec.decor.frame === 'double') {
    ops.push({ kind: 'rect', x: inset, y: inset, w: W - inset * 2, h: H - inset * 2, fill: 'none', stroke: fc, strokeWidth: 4 });
    ops.push({ kind: 'rect', x: inset + 14, y: inset + 14, w: W - (inset + 14) * 2, h: H - (inset + 14) * 2, fill: 'none', stroke: fc, strokeWidth: 2 });
  }
  if (spec.decor.frame === 'rounded') ops.push({ kind: 'rect', x: inset, y: inset, w: W - inset * 2, h: H - inset * 2, rx: 40, fill: 'none', stroke: fc, strokeWidth: 6 });
  if (spec.decor.frame === 'corners') {
    const L = 90;
    const a = inset;
    const b = W - inset;
    const c = H - inset;
    for (const d of [`M${a} ${a + L}V${a}H${a + L}`, `M${b - L} ${a}H${b}V${a + L}`, `M${a} ${c - L}V${c}H${a + L}`, `M${b - L} ${c}H${b}V${c - L}`]) ops.push({ kind: 'path', d, stroke: fc, strokeWidth: 6, fill: 'none' });
  }

  // ---- accent bar, quote marks, label
  const box = layout.box;
  if (spec.decor.accentBar) {
    const first = layout.runs[0];
    const ay = Math.max(pad * 0.6, (first ? first.y - first.size - 40 : box.y - 30));
    const ax = t.align === 'center' ? W / 2 - 36 : t.align === 'right' ? box.x + box.w - 72 : box.x;
    ops.push({ kind: 'rect', x: ax, y: ay, w: 72, h: 6, rx: 3, fill: spec.emphasis.colour });
  }
  if (spec.decor.quotes) {
    const qx = t.align === 'center' ? W / 2 : t.align === 'right' ? box.x + box.w - 70 : box.x;
    ops.push({ kind: 'text', text: '“', x: qx, y: box.y - 4, size: 150, font: 'serif', weight: 3, fill: spec.emphasis.colour, letterSpacing: 0, anchor: t.align === 'center' ? 'middle' : 'start' });
  }
  if (layout.label) ops.push({ kind: 'text', text: layout.label.text, x: layout.label.x, y: layout.label.y, size: layout.label.size, font: 'sans', weight: 2, fill: spec.credits.colour, letterSpacing: 0.15, anchor: 'start' });

  // ---- emphasis shapes behind words
  const em = spec.emphasis;
  for (const r of layout.runs) {
    if (!r.emphasis) continue;
    if (em.style === 'marker') ops.push({ kind: 'rect', x: r.x - r.size * 0.08, y: r.y - r.size * 0.78, w: r.width + r.size * 0.16, h: r.size * 0.92, rx: r.size * 0.12, fill: withAlpha(em.colour, 0.45) });
    if (em.style === 'box') ops.push({ kind: 'rect', x: r.x - r.size * 0.12, y: r.y - r.size * 0.86, w: r.width + r.size * 0.24, h: r.size * 1.08, rx: r.size * 0.1, fill: 'none', stroke: em.colour, strokeWidth: Math.max(3, r.size * 0.06) });
    if (em.style === 'underline') {
      const uy = r.y + r.size * 0.14;
      ops.push({ kind: 'path', d: `M${r.x} ${uy}H${r.x + r.width}`, stroke: em.colour, strokeWidth: Math.max(3, r.size * 0.08) });
    }
  }

  // ---- lyrics
  const effect = spec.decor.effect === 'none' ? undefined : { kind: spec.decor.effect, colour: spec.decor.effectColour };
  for (const r of layout.runs) {
    const fill = r.emphasis && em.style === 'colour' ? em.colour : t.colour;
    const weight = r.emphasis && em.style === 'bold' ? 3 : t.weight;
    ops.push({ kind: 'text', text: r.text, x: r.x, y: r.y, size: r.size, font: t.font, weight, fill, letterSpacing: t.letterSpacing, anchor: 'start', effect });
  }
  for (const c of layout.chords) ops.push({ kind: 'text', text: c.chord, x: c.x, y: c.y, size: c.size, font: 'sans', weight: 3, fill: t.chordColour, letterSpacing: 0, anchor: 'start' });

  // ---- divider under the words
  if (spec.decor.divider && layout.runs.length) {
    const last = layout.runs[layout.runs.length - 1];
    const dy = Math.min(H - pad * 0.6, last.y + last.size * 0.55);
    ops.push({ kind: 'rect', x: box.x, y: dy, w: Math.min(220, box.w), h: 3, fill: spec.credits.colour });
  }

  // ---- credits and page number
  const cl = layout.credits.line;
  if (cl) ops.push({ kind: 'text', text: cl.text, x: cl.x, y: cl.y, size: cl.size, font: t.font === 'hand' ? 'sans' : t.font, weight: 1, fill: spec.credits.colour, letterSpacing: 0, anchor: 'start' });
  if (opts.page && opts.page.of > 1) {
    const py = spec.credits.place === 'top' ? H - pad * 0.6 : pad * 0.6 + 24;
    ops.push({ kind: 'text', text: `${opts.page.n}/${opts.page.of}`, x: W - pad * 0.6, y: py, size: 26, font: 'sans', weight: 2, fill: spec.credits.colour, letterSpacing: 0.05, anchor: 'end' });
  }
  return ops;
}
