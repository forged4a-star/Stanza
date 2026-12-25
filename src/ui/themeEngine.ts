/**
 * Turns a background (plus the person's accent and type) into the theme the
 * whole app draws with. No React in here, so it can be tested on its own.
 */
import { presetOf, type Background, type SceneId } from '../core/worlds/background';
import { alpha, contrast, fromHsl, mix, shiftHue, toHsl } from './color';
import { FONT_FAMILIES } from './fontFamilies';
import type { Tweaks } from './tweaks';

export type PaletteName = 'calm' | 'vivid' | 'colorblind';

/** Labels, lines and the colours of the three kinds of work. */
export interface PresetInfo {
  /** border weight in px */
  line: number;
  /** the typeface for small labels */
  labelFont?: string;
  labelFontBold?: string;
  spaces: { songs: string; story: string; comics: string };
  /** the accent as text or a thin line */
  ink: string;
}

/** What the backdrop draws, and every colour text may sit on because of it. */
export interface PageInfo {
  from: string;
  to: string;
  scene: SceneId;
  /** scene colours, back to front */
  layers: string[];
  photo: string | null;
  /** laid over a photo so that text can be read on any picture */
  scrim: { color: string; opacity: number } | null;
  behind: string[];
}

export interface Theme {
  dark: boolean;
  preset: PresetInfo;
  page: PageInfo;
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  textDim: string;
  textFaint: string;
  accent: string;
  accentText: string;
  danger: string;
  warn: string;
  ok: string;
  record: string;
  backdrop: string;
  /** colours for rhyme families / sound groups */
  palette: string[];
  /** stronger variant of each palette colour, for text/underlines */
  paletteInk: string[];
  chord: string;
  accent2: string;
  /** the fill for primary buttons and highlights */
  gradient: string;
  /** corner radii */
  r: { sm: number; md: number; lg: number; xl: number; pill: number };
  /** scale a spacing value */
  sp: (n: number) => number;
  shadow: { card: string | undefined; glow: string };
  /** heading and lyric typefaces (undefined = system font) */
  fonts: { display?: string; displayBold?: string; lyric?: string; lyricBold?: string };
  /** the metrics every lyric line must share, so the editor and its overlay always line up */
  lyric: { fontFamily?: string; fontSize: number; lineHeight: number };
}

const PALETTES: Record<PaletteName, { light: string[]; dark: string[] }> = {
  calm: {
    light: ['#f6d58e', '#a9d8f5', '#f3b2b9', '#b9e3b0', '#d7c2f2', '#f7c39b', '#9fe0dc', '#e6d7a1', '#c4d0f7', '#f1b4e0'],
    dark: ['#7a6326', '#2b5c7d', '#7a3640', '#3e6b35', '#5a4682', '#80502b', '#2b6f6a', '#6b6230', '#3d4f86', '#7a3a6a'],
  },
  vivid: {
    light: ['#ffd23f', '#5ec2ff', '#ff7a8a', '#7be06e', '#c08cff', '#ffa45c', '#3fe0d0', '#e8e85a', '#8aa2ff', '#ff8adf'],
    dark: ['#a68400', '#00639c', '#a8283a', '#2f8a24', '#6c2fc0', '#b55b0d', '#008f82', '#8c8c00', '#2f47c2', '#b0288f'],
  },
  // Okabe–Ito: distinguishable with the common forms of colour blindness
  colorblind: {
    light: ['#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#d55e00', '#cc79a7', '#999999'],
    dark: ['#b37a00', '#2e86b8', '#00785a', '#a39a1c', '#005a8c', '#a84a00', '#a35a86', '#6e6e6e'],
  },
};

const INK: Record<PaletteName, string[]> = {
  calm: ['#9a6b00', '#1f6b99', '#a8323f', '#2f7a24', '#6a44a8', '#a85a1c', '#1b7f78', '#7d6d12', '#3550a8', '#a33188'],
  vivid: ['#a68400', '#00639c', '#a8283a', '#2f8a24', '#6c2fc0', '#b55b0d', '#008f82', '#8c8c00', '#2f47c2', '#b0288f'],
  colorblind: ['#b37a00', '#2e86b8', '#00785a', '#8a8200', '#005a8c', '#a84a00', '#a35a86', '#6e6e6e'],
};

export const LYRIC_SIZE = { min: 15, max: 30, default: 19 };
export const LINE_SPACING = { min: 1.25, max: 1.95, default: 1.55 };
/** the least a photo is covered: white text stays readable on a white picture */
const MIN_SCRIM = 0.62;
const MIN = 4.6;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const worst = (c: string, behind: string[]) => Math.min(...behind.map((b) => contrast(c, b)));

/** Move a colour toward the text side until it reads on everything behind it. */
function legible(fg: string, behind: string[], light: boolean): string {
  if (worst(fg, behind) >= MIN) return fg;
  const [h, s, l] = toHsl(fg);
  for (let i = 1; i <= 40; i++) {
    const next = fromHsl(h, s, clamp(l + (light ? 1 : -1) * i * 0.025, 0, 1));
    if (worst(next, behind) >= MIN) return next;
  }
  return light ? '#ffffff' : '#000000';
}

export function themeFromBackground(bg: Background, wantDark: boolean, custom: Tweaks = {}, palette: PaletteName = 'calm'): Theme {
  const p = bg.kind === 'preset' ? presetOf(bg.id) : null;
  let from: string;
  let to: string;
  if (p) [from, to] = wantDark ? p.dark : p.light;
  else if (bg.kind === 'color') [from, to] = [bg.color, bg.color2 ?? bg.color];
  else {
    const tone = bg.kind === 'photo' ? bg.color : undefined;
    from = mix(wantDark ? '#0b0c10' : '#ffffff', tone ?? (wantDark ? '#0b0c10' : '#ffffff'), 0.08);
    to = from;
  }
  // white text on dark colours, black on light ones; a colour in the middle needs pure black or white
  const light = contrast('#ffffff', from) >= contrast('#000000', from);
  const pure = light ? '#ffffff' : '#000000';
  const away = light ? '#000000' : '#ffffff';
  // the second colour may not fight the text either
  for (let i = 0; i < 40 && contrast(pure, to) < 5.2 && contrast(pure, to) < contrast(pure, from); i++) to = mix(to, from, 0.12);
  if (contrast(pure, to) < 4.6) to = from;
  const room = Math.min(contrast(pure, from), contrast(pure, to));
  /** a shade near `c`: toward the text when there is contrast to spare, away from it when there isn't */
  const shade = (c: string, k: number) => (room > 9 ? mix(c, pure, k) : mix(c, away, k * 1.4));

  const photo = bg.kind === 'photo' ? bg.photo : null;
  const scrim = bg.kind === 'photo' ? { color: from, opacity: MIN_SCRIM + (0.94 - MIN_SCRIM) * bg.dim } : null;
  const scene: SceneId = bg.kind === 'photo' ? 'none' : (bg.scene ?? p?.scene ?? 'none');
  const own = p && (light ? p.accent : p.accentLight);
  const tint = own ?? shiftHue(from, 24);
  const layers = scene === 'none' ? [] : [0.05, 0.08, 0.11].map((k) => shade(mix(to, tint, room > 9 ? k : 0), k));
  const behind = [from, to, ...layers, ...(scrim ? ['#ffffff', '#000000'].map((px) => mix(px, scrim.color, scrim.opacity)) : [])];

  // light panels are paler than the page; on white itself they are a touch darker
  const pale = !light && contrast(from, '#ffffff') > 1.08;
  const surface = pale ? mix(from, '#ffffff', 0.6) : shade(from, 0.07);
  const surface2 = pale ? mix(from, '#ffffff', 0.32) : shade(from, 0.12);
  const all = [...behind, surface, surface2];
  const text = worst(light ? '#f7f5f2' : '#17151a', all) >= 7 ? (light ? '#f7f5f2' : '#17151a') : pure;
  const ink = (c: string) => legible(c, all, light);
  const textDim = ink(mix(text, from, 0.28));
  const textFaint = ink(mix(text, from, 0.42));

  const accent = ink(custom.accent ?? own ?? fromHsl(toHsl(from)[0] + 165, 0.85, light ? 0.68 : 0.36));
  const accentText = contrast(accent, '#16151a') >= contrast(accent, '#ffffff') ? (contrast(accent, '#16151a') >= 4.5 ? '#16151a' : '#000000') : '#ffffff';
  const hue = (h: number) => ink(fromHsl(h, 0.7, light ? 0.72 : 0.34));
  const marks = (light ? PALETTES[palette].dark : PALETTES[palette].light).map((c) => (contrast(text, c) >= MIN ? c : legibleFill(c, text, light)));

  const lf = FONT_FAMILIES[custom.lyricFont ?? 'sans'];
  const df = FONT_FAMILIES[custom.displayFont ?? 'grotesk'];
  const label = FONT_FAMILIES.grotesk;
  const fontSize = Math.round(clamp(custom.lyricSize ?? LYRIC_SIZE.default, LYRIC_SIZE.min, LYRIC_SIZE.max) * lf.scale * 10) / 10;
  const lineHeight = Math.round(fontSize * clamp(custom.lineSpacing ?? LINE_SPACING.default, LINE_SPACING.min, LINE_SPACING.max));

  return {
    dark: light,
    page: { from, to, scene, layers, photo, scrim, behind },
    preset: { line: 1, labelFont: label.regular, labelFontBold: label.bold, ink: accent, spaces: { songs: accent, story: hue(38), comics: hue(330) } },
    bg: from,
    surface,
    surface2,
    border: mix(from, text, light ? 0.2 : 0.18),
    text,
    textDim,
    textFaint,
    accent,
    accentText,
    danger: hue(4),
    warn: hue(42),
    ok: hue(145),
    record: '#e5484d',
    backdrop: light ? 'rgba(0,0,0,0.6)' : 'rgba(20,18,15,0.38)',
    palette: marks,
    paletteInk: light ? PALETTES[palette].light : INK[palette],
    chord: accent,
    accent2: shiftHue(accent, 28),
    gradient: `linear-gradient(${accent}, ${accent})`,
    r: { sm: 8, md: 14, lg: 22, xl: 32, pill: 999 },
    sp: (n: number) => n,
    shadow: { card: undefined, glow: 'none' },
    fonts: { display: df.regular, displayBold: df.bold, lyric: lf.regular, lyricBold: lf.bold },
    lyric: { fontFamily: lf.regular, fontSize, lineHeight },
  };
}

/** a highlight fill behind text: darker under white text, lighter under black */
function legibleFill(c: string, text: string, light: boolean): string {
  let out = c;
  for (let i = 0; i < 40 && contrast(text, out) < MIN; i++) out = mix(out, light ? '#000000' : '#ffffff', 0.08);
  return out;
}

export { alpha };
