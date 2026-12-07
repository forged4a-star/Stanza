/**
 * A lyric card is a stack of independent modules — canvas, background, text,
 * emphasis, decorations, credits — each with its own settings. A preset or a
 * saved style is just a filled-in spec. What the card says (which lines,
 * which words are highlighted) is kept apart, so changing the look never
 * changes the words.
 */

export type Shape = 'square' | 'portrait' | 'story' | 'landscape' | 'threeFour';
export const SHAPES: Shape[] = ['portrait', 'square', 'story', 'landscape', 'threeFour'];
export const SHAPE_HEIGHT: Record<Shape, number> = { square: 1080, portrait: 1350, story: 1920, landscape: 608, threeFour: 1440 };
export const SHAPE_NAMES: Record<Shape, string> = { portrait: 'Portrait 4:5', square: 'Square', story: 'Story 9:16', landscape: 'Wide 16:9', threeFour: '3:4' };
export const CARD_W = 1080;

/** the same ids as src/ui/fontFamilies.ts */
export type FontId = 'system' | 'sans' | 'serif' | 'display' | 'hand' | 'mono' | 'grotesk';
export const FONT_IDS: FontId[] = ['sans', 'serif', 'display', 'hand', 'mono', 'grotesk', 'system'];
export type BgKind = 'solid' | 'linear' | 'radial' | 'pattern' | 'photo';
export const BG_KINDS: BgKind[] = ['solid', 'linear', 'radial', 'pattern', 'photo'];
export type Pattern = 'dots' | 'grid' | 'stripes' | 'checker' | 'waves';
export const PATTERNS: Pattern[] = ['dots', 'grid', 'stripes', 'checker', 'waves'];
export type EmphasisStyle = 'colour' | 'marker' | 'underline' | 'box' | 'bold';
export const EMPHASIS: EmphasisStyle[] = ['colour', 'marker', 'underline', 'box', 'bold'];
export type Frame = 'none' | 'thin' | 'double' | 'rounded' | 'corners';
export const FRAMES: Frame[] = ['none', 'thin', 'double', 'rounded', 'corners'];
export type Effect = 'none' | 'shadow' | 'outline' | 'glow';
export const EFFECTS: Effect[] = ['none', 'shadow', 'outline', 'glow'];
export type TextCase = 'asis' | 'upper' | 'lower' | 'title';
export type Align = 'left' | 'center' | 'right';
export type Vertical = 'top' | 'middle' | 'bottom';

export interface CardSpec {
  version: 1;
  presetId: string | null;
  canvas: { shape: Shape; padding: number };
  background: { kind: BgKind; base: string; stops: string[]; angle: number; pattern: Pattern; patternColour: string; photo: string | null; dim: number; tint: string | null; grain: number; vignette: number };
  text: { font: FontId; weight: 1 | 2 | 3; case: TextCase; align: Align; vertical: Vertical; size: 'auto' | number; lineSpacing: number; letterSpacing: number; colour: string; chords: boolean; chordColour: string };
  emphasis: { style: EmphasisStyle; colour: string };
  decor: { quotes: boolean; frame: Frame; frameColour: string; accentBar: boolean; divider: boolean; sectionLabel: boolean; effect: Effect; effectColour: string };
  credits: { title: boolean; artist: boolean; handle: boolean; footer: string; place: 'top' | 'bottom'; colour: string; align: Align };
}

export interface CardLine {
  id: string;
  text: string;
  chords: { syl: number; chord: string }[];
}

export interface CardContent {
  lineIds: string[];
  lines: CardLine[];
  /** `${lineId}:${wordIndex}` */
  highlights: string[];
  title: string;
  artist: string;
  handle: string;
  sectionLabel: string;
}

export const DEFAULT_SPEC: CardSpec = {
  version: 1,
  presetId: null,
  canvas: { shape: 'portrait', padding: 96 },
  background: { kind: 'solid', base: '#f7f3ea', stops: ['#f7f3ea', '#e9dfcc'], angle: 160, pattern: 'dots', patternColour: '#00000014', photo: null, dim: 0.35, tint: null, grain: 0, vignette: 0 },
  text: { font: 'serif', weight: 1, case: 'asis', align: 'left', vertical: 'middle', size: 'auto', lineSpacing: 1.35, letterSpacing: 0, colour: '#1f1b16', chords: false, chordColour: '#b4722a' },
  emphasis: { style: 'colour', colour: '#b4722a' },
  decor: { quotes: false, frame: 'none', frameColour: '#1f1b16', accentBar: true, divider: false, sectionLabel: false, effect: 'none', effectColour: '#00000066' },
  credits: { title: true, artist: true, handle: false, footer: '', place: 'bottom', colour: '#7d7466', align: 'left' },
};

export const isColour = (s: unknown): s is string => typeof s === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s);

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const one = <T>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);
const col = (v: unknown, d: string) => (isColour(v) ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const str = (v: unknown, d: string, max = 80) => (typeof v === 'string' ? v.slice(0, max) : d);

/** Read any spec-shaped value: missing parts get defaults, numbers are clamped, unknown keys and bad colours are dropped. */
export function parseSpec(raw: unknown): CardSpec {
  const r = obj(raw);
  const D = DEFAULT_SPEC;
  const c = obj(r.canvas);
  const b = obj(r.background);
  const t = obj(r.text);
  const e = obj(r.emphasis);
  const d = obj(r.decor);
  const cr = obj(r.credits);
  const stops = Array.isArray(b.stops) ? b.stops.filter(isColour).slice(0, 3) : [];
  return {
    version: 1,
    presetId: typeof r.presetId === 'string' ? r.presetId.slice(0, 80) : null,
    canvas: { shape: one(c.shape, SHAPES, D.canvas.shape), padding: num(c.padding, 48, 200, D.canvas.padding) },
    background: {
      kind: one(b.kind, BG_KINDS, D.background.kind),
      base: col(b.base, D.background.base),
      stops: stops.length >= 2 ? stops : [...D.background.stops],
      angle: num(b.angle, 0, 360, D.background.angle),
      pattern: one(b.pattern, PATTERNS, D.background.pattern),
      patternColour: col(b.patternColour, D.background.patternColour),
      photo: typeof b.photo === 'string' && b.photo ? b.photo.slice(0, 200) : null,
      dim: num(b.dim, 0, 0.8, D.background.dim),
      tint: isColour(b.tint) ? b.tint : null,
      grain: num(b.grain, 0, 1, D.background.grain),
      vignette: num(b.vignette, 0, 1, D.background.vignette),
    },
    text: {
      font: one(t.font, FONT_IDS, D.text.font),
      weight: one(t.weight, [1, 2, 3] as const, D.text.weight),
      case: one(t.case, ['asis', 'upper', 'lower', 'title'] as const, D.text.case),
      align: one(t.align, ['left', 'center', 'right'] as const, D.text.align),
      vertical: one(t.vertical, ['top', 'middle', 'bottom'] as const, D.text.vertical),
      size: t.size === 'auto' ? 'auto' : typeof t.size === 'number' ? num(t.size, 34, 160, 72) : D.text.size,
      lineSpacing: num(t.lineSpacing, 1, 2, D.text.lineSpacing),
      letterSpacing: num(t.letterSpacing, -0.05, 0.3, D.text.letterSpacing),
      colour: col(t.colour, D.text.colour),
      chords: bool(t.chords, D.text.chords),
      chordColour: col(t.chordColour, D.text.chordColour),
    },
    emphasis: { style: one(e.style, EMPHASIS, D.emphasis.style), colour: col(e.colour, D.emphasis.colour) },
    decor: {
      quotes: bool(d.quotes, D.decor.quotes),
      frame: one(d.frame, FRAMES, D.decor.frame),
      frameColour: col(d.frameColour, D.decor.frameColour),
      accentBar: bool(d.accentBar, D.decor.accentBar),
      divider: bool(d.divider, D.decor.divider),
      sectionLabel: bool(d.sectionLabel, D.decor.sectionLabel),
      effect: one(d.effect, EFFECTS, D.decor.effect),
      effectColour: col(d.effectColour, D.decor.effectColour),
    },
    credits: {
      title: bool(cr.title, D.credits.title),
      artist: bool(cr.artist, D.credits.artist),
      handle: bool(cr.handle, D.credits.handle),
      footer: str(cr.footer, D.credits.footer),
      place: one(cr.place, ['top', 'bottom'] as const, D.credits.place),
      colour: col(cr.colour, D.credits.colour),
      align: one(cr.align, ['left', 'center', 'right'] as const, D.credits.align),
    },
  };
}

// ------------------------------------------------------------------ style codes

const PREFIX = 'stanza-card/';

function toB64url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** A shareable text code for a card's look. Photos stay on this device. */
export function encodeStyle(spec: CardSpec, name: string): string {
  const clean = { ...spec, background: { ...spec.background, photo: null } };
  return `${PREFIX}1/${toB64url(JSON.stringify({ name: name.slice(0, 60), spec: clean }))}`;
}

export function decodeStyle(code: string): { ok: true; name: string; spec: CardSpec } | { ok: false; error: string } {
  const m = /^stanza-card\/(\d+)\/(.*)$/.exec(code.trim());
  if (!m) return { ok: false, error: 'That is not a card style code.' };
  if (m[1] !== '1') return { ok: false, error: 'That code is from a newer version of Stanza. Update the app to use it.' };
  if (!m[2]) return { ok: false, error: 'That code is empty.' };
  try {
    const data = JSON.parse(fromB64url(m[2])) as { name?: unknown; spec?: unknown };
    if (!data || typeof data !== 'object' || !data.spec) return { ok: false, error: 'That code has no style in it.' };
    const spec = parseSpec(data.spec);
    spec.background.photo = null;
    return { ok: true, name: typeof data.name === 'string' && data.name.trim() ? data.name.slice(0, 60) : 'Shared style', spec };
  } catch {
    return { ok: false, error: 'That code is damaged. Copy it again.' };
  }
}
