/**
 * Lyric card presets: 16 families (each a layout and decoration personality,
 * one or more per category), each in two variants, each in every palette
 * whose mood suits it. That makes several hundred presets from a small,
 * readable amount of design data.
 */
import { MOODS, PALETTES, type Mood, type Palette } from './palettes';
import { DEFAULT_SPEC, parseSpec, type CardSpec } from './spec';

export type Category = 'Minimal' | 'Bold' | 'Gradient' | 'Neon' | 'Vintage' | 'Paper' | 'Film' | 'Handwritten' | 'Typewriter' | 'Poster' | 'Pastel' | 'Dark' | 'Photo' | 'Quote' | 'Polaroid' | 'Magazine';
export const CATEGORIES: Category[] = ['Minimal', 'Bold', 'Gradient', 'Neon', 'Vintage', 'Paper', 'Film', 'Handwritten', 'Typewriter', 'Poster', 'Pastel', 'Dark', 'Photo', 'Quote', 'Polaroid', 'Magazine'];

type Patch = { [K in keyof CardSpec]?: Partial<CardSpec[K]> };

export interface Family {
  id: string;
  name: string;
  category: Category;
  moods: Mood[];
  tags: string[];
  /** two variants per family: [a, b] */
  variants: [string, string];
  make: (p: Palette, variant: 0 | 1) => Patch;
}

function merge(base: CardSpec, patch: Patch): CardSpec {
  const out = JSON.parse(JSON.stringify(base)) as CardSpec;
  for (const k of Object.keys(patch) as (keyof CardSpec)[]) {
    const v = patch[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(out[k] as object, v);
    else if (v !== undefined) (out as unknown as Record<string, unknown>)[k] = v;
  }
  return out;
}

/** Colours every family shares: text, credits, emphasis and frame follow the palette. */
const colours = (p: Palette): Patch => ({
  background: { base: p.bg, stops: [p.bg, p.bg2], patternColour: p.fg + '14' },
  text: { colour: p.fg, chordColour: p.accent },
  emphasis: { colour: p.accent },
  decor: { frameColour: p.fg },
  credits: { colour: p.sub },
});

export const FAMILIES: Family[] = [
  { id: 'minimal', name: 'Minimal', category: 'Minimal', moods: ['light', 'dark', 'mono', 'pastel'], tags: ['clean', 'simple'], variants: ['Left', 'Centred'],
    make: (_p, v) => ({ text: { font: 'sans', align: v ? 'center' : 'left', weight: 1 }, decor: { accentBar: !v }, credits: { align: v ? 'center' : 'left' } }) },
  { id: 'bold', name: 'Bold', category: 'Bold', moods: ['vivid', 'dark', 'neon', 'mono'], tags: ['loud', 'heavy', 'caps'], variants: ['Block', 'Stack'],
    make: (_p, v) => ({ text: { font: 'grotesk', weight: 3, case: 'upper', align: v ? 'left' : 'center', lineSpacing: 1.1, letterSpacing: -0.02 }, emphasis: { style: 'box' }, decor: { accentBar: false } }) },
  { id: 'gradient', name: 'Gradient', category: 'Gradient', moods: ['vivid', 'pastel', 'neon', 'dark'], tags: ['colour', 'smooth', 'glow'], variants: ['Linear', 'Radial'],
    make: (p, v) => ({ background: { kind: v ? 'radial' : 'linear', stops: [p.bg, p.bg2, p.accent], angle: 150 }, text: { font: 'sans', weight: 2, align: 'center' }, decor: { effect: 'shadow', accentBar: false }, credits: { align: 'center' } }) },
  { id: 'neon', name: 'Neon', category: 'Neon', moods: ['neon', 'dark'], tags: ['glow', 'night', 'club'], variants: ['Glow', 'Outline'],
    make: (p, v) => ({ text: { font: v ? 'mono' : 'grotesk', weight: 3, align: 'center', case: v ? 'upper' : 'asis' }, decor: { effect: v ? 'outline' : 'glow', effectColour: p.accent, accentBar: false }, emphasis: { style: 'colour' }, background: { vignette: 0.4 } }) },
  { id: 'vintage', name: 'Vintage', category: 'Vintage', moods: ['earthy', 'light', 'pastel'], tags: ['retro', 'old', 'warm', 'grain'], variants: ['Framed', 'Faded'],
    make: (_p, v) => ({ text: { font: 'serif', case: 'title', align: 'center' }, decor: { frame: v ? 'none' : 'double', accentBar: false }, background: { grain: 0.35, vignette: v ? 0.45 : 0.25 }, credits: { align: 'center' } }) },
  { id: 'paper', name: 'Notebook', category: 'Paper', moods: ['light', 'earthy', 'pastel'], tags: ['paper', 'journal', 'notes'], variants: ['Grid', 'Lined'],
    make: (_p, v) => ({ background: { kind: 'pattern', pattern: v ? 'stripes' : 'grid', grain: 0.15 }, text: { font: 'hand', weight: 2, align: 'left' }, emphasis: { style: 'marker' } }) },
  { id: 'film', name: 'Film still', category: 'Film', moods: ['dark', 'mono', 'earthy'], tags: ['cinema', 'subtitle', 'movie'], variants: ['Subtitle', 'Title card'],
    make: (_p, v) => ({ text: { font: 'sans', case: v ? 'upper' : 'asis', letterSpacing: v ? 0.15 : 0.02, align: 'center', vertical: v ? 'middle' : 'bottom' }, background: { vignette: 0.55, grain: 0.2 }, decor: { accentBar: false }, credits: { place: 'top', align: 'center' } }) },
  { id: 'handwritten', name: 'Handwritten', category: 'Handwritten', moods: ['light', 'pastel', 'earthy'], tags: ['hand', 'personal', 'diary'], variants: ['Quote', 'Note'],
    make: (_p, v) => ({ text: { font: 'hand', weight: 2, align: v ? 'left' : 'center' }, decor: { quotes: !v, accentBar: false }, emphasis: { style: 'marker' }, credits: { align: v ? 'left' : 'center' } }) },
  { id: 'typewriter', name: 'Typewriter', category: 'Typewriter', moods: ['light', 'mono', 'earthy'], tags: ['type', 'mono', 'manuscript'], variants: ['Page', 'Label'],
    make: (_p, v) => ({ text: { font: 'mono', align: 'left', vertical: v ? 'top' : 'middle', lineSpacing: 1.5 }, background: { grain: 0.2 }, emphasis: { style: 'underline' }, decor: { sectionLabel: true, accentBar: false } }) },
  { id: 'poster', name: 'Poster', category: 'Poster', moods: ['vivid', 'dark', 'light'], tags: ['gig', 'show', 'loud'], variants: ['Top', 'Bottom'],
    make: (_p, v) => ({ text: { font: 'display', weight: 3, case: 'upper', align: 'left', vertical: v ? 'bottom' : 'top', lineSpacing: 1.05 }, decor: { accentBar: true, divider: true }, credits: { place: v ? 'top' : 'bottom' } }) },
  { id: 'soft', name: 'Soft', category: 'Pastel', moods: ['pastel', 'light'], tags: ['gentle', 'sweet', 'round'], variants: ['Glow', 'Card'],
    make: (p, v) => ({ background: { kind: v ? 'solid' : 'radial', stops: [p.bg, p.bg2] }, text: { font: 'sans', weight: 2, align: 'center' }, emphasis: { style: 'marker' }, decor: { frame: v ? 'rounded' : 'none', accentBar: false }, credits: { align: 'center' } }) },
  { id: 'night', name: 'After dark', category: 'Dark', moods: ['dark', 'mono', 'neon'], tags: ['night', 'moody', 'quiet'], variants: ['Thin frame', 'Open'],
    make: (_p, v) => ({ text: { font: 'serif', align: 'center' }, decor: { frame: v ? 'none' : 'thin', accentBar: false }, background: { vignette: 0.3 }, credits: { align: 'center' } }) },
  { id: 'photo', name: 'Photo', category: 'Photo', moods: ['dark', 'mono', 'vivid'], tags: ['picture', 'image', 'background'], variants: ['Caption', 'Centre'],
    make: (p, v) => ({ background: { kind: 'photo', dim: 0.45, tint: v ? p.bg : null }, text: { font: 'sans', weight: 3, align: v ? 'center' : 'left', vertical: v ? 'middle' : 'bottom' }, decor: { effect: 'shadow', accentBar: false } }) },
  { id: 'quote', name: 'Big quote', category: 'Quote', moods: ['light', 'dark', 'pastel', 'earthy'], tags: ['quote', 'lyric', 'words'], variants: ['Serif', 'Sans'],
    make: (_p, v) => ({ text: { font: v ? 'sans' : 'serif', weight: v ? 2 : 1, align: 'center' }, decor: { quotes: true, accentBar: false }, credits: { align: 'center' } }) },
  { id: 'polaroid', name: 'Polaroid', category: 'Polaroid', moods: ['light', 'pastel', 'earthy'], tags: ['photo', 'snapshot', 'memory'], variants: ['Classic', 'Tilt'],
    make: (_p, v) => ({ canvas: { padding: 140 }, text: { font: 'hand', weight: 2, align: 'center', vertical: v ? 'top' : 'middle' }, decor: { frame: 'rounded', accentBar: false }, credits: { align: 'center' } }) },
  { id: 'magazine', name: 'Magazine', category: 'Magazine', moods: ['light', 'dark', 'vivid', 'mono'], tags: ['editorial', 'print', 'feature'], variants: ['Feature', 'Column'],
    make: (_p, v) => ({ text: { font: 'display', weight: 2, align: 'left', letterSpacing: v ? 0.04 : 0 }, decor: { divider: true, sectionLabel: true, accentBar: false }, credits: { place: 'top' }, emphasis: { style: v ? 'underline' : 'bold' } }) },
];

export interface Preset {
  id: string;
  name: string;
  category: Category;
  family: string;
  palette: string;
  tags: string[];
  spec: CardSpec;
}

let cache: Preset[] | null = null;

export function allPresets(): Preset[] {
  if (cache) return cache;
  const out: Preset[] = [];
  for (const f of FAMILIES) {
    for (const v of [0, 1] as const) {
      for (const p of PALETTES) {
        if (!f.moods.includes(p.mood)) continue;
        const spec = parseSpec(merge(merge(DEFAULT_SPEC, colours(p)), f.make(p, v)));
        const id = `${f.id}-${v ? 'b' : 'a'}.${p.id}`;
        spec.presetId = id;
        out.push({ id, name: `${f.name} ${f.variants[v]} · ${p.name}`, category: f.category, family: f.id, palette: p.id, tags: [...f.tags, p.mood, p.name.toLowerCase(), f.variants[v].toLowerCase()], spec });
      }
    }
  }
  cache = out;
  return out;
}

export function presetById(id: string): Preset | null {
  return allPresets().find((p) => p.id === id) ?? null;
}

export function searchPresets(q: string, category?: Category): Preset[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return allPresets().filter((p) => (!category || p.category === category) && words.every((w) => p.name.toLowerCase().includes(w) || p.category.toLowerCase().includes(w) || p.tags.some((t) => t.includes(w))));
}

function rand(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shufflePreset(category: Category | null, seed: number): Preset {
  const pool = category ? allPresets().filter((p) => p.category === category) : allPresets();
  return pool[Math.floor(rand(seed)() * pool.length)];
}

/** Same layout, another palette that suits the same family. */
export function remixColours(spec: CardSpec, seed: number): CardSpec {
  const family = FAMILIES.find((f) => spec.presetId?.startsWith(f.id + '-'));
  const moods = family?.moods ?? MOODS;
  const choices = PALETTES.filter((p) => moods.includes(p.mood) && p.bg !== spec.background.base);
  const pick = choices[Math.floor(rand(seed)() * choices.length)] ?? PALETTES[0];
  return applyPalette(spec, pick);
}

/** Recolour a card with a palette, keeping its layout. */
export function applyPalette(spec: CardSpec, pick: Palette): CardSpec {
  const recoloured = merge(spec, colours(pick));
  // gradients take the palette's pair (and accent for three stops)
  if (spec.background.stops.length === 3) recoloured.background.stops = [pick.bg, pick.bg2, pick.accent];
  if (spec.decor.effect === 'glow' || spec.decor.effect === 'outline') recoloured.decor.effectColour = pick.accent;
  if (spec.background.tint) recoloured.background.tint = pick.bg;
  return parseSpec(recoloured);
}
