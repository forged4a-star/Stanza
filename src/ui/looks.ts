/**
 * Looks: complete, hand-tuned visual styles. Each has a dark and a light
 * version, its own typefaces, corner roundness and background. Everything
 * can then be adjusted on top (accent colour, shape, spacing, type).
 */
import { ensureContrast, mix } from './color';
import type { FontKey } from './fontFamilies';

export type Density = 'compact' | 'comfortable' | 'roomy';
export type BgStyle = 'solid' | 'glow';
export type SurfaceStyle = 'soft' | 'flat' | 'outline';
/** buttons and highlights: one flat colour (calm) or a two-colour gradient */
export type Fill = 'flat' | 'gradient';

export interface LookColors {
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  textDim: string;
  textFaint: string;
  accent: string;
  /** the second colour of the accent gradient */
  accent2: string;
  danger: string;
  warn: string;
  ok: string;
  record: string;
  chord: string;
}

/** What a person changes on top of a look. Anything left out follows the look. */
export interface LookCustom {
  accent?: string;
  radius?: number;
  density?: Density;
  lyricFont?: FontKey;
  displayFont?: FontKey;
  lyricSize?: number;
  lineSpacing?: number;
  bgStyle?: BgStyle;
  surfaceStyle?: SurfaceStyle;
  fill?: Fill;
}

export interface Look {
  id: string;
  name: string;
  blurb: string;
  dark: LookColors;
  light: LookColors;
  /** corner roundness, 0 (square) to 1 (very round) */
  radius: number;
  density: Density;
  lyricFont: FontKey;
  displayFont: FontKey;
  bgStyle: BgStyle;
  surfaceStyle: SurfaceStyle;
  /** a quiet, low-saturation look */
  muted?: boolean;
}

export const LOOKS: Look[] = [
  {
    id: 'midnight',
    name: 'Midnight',
    blurb: 'Studio at night. Amber and coral on deep blue-black.',
    radius: 0.62,
    density: 'comfortable',
    lyricFont: 'sans',
    displayFont: 'display',
    bgStyle: 'solid',
    surfaceStyle: 'soft',
    dark: { bg: '#0d0f14', surface: '#151922', surface2: '#1e2330', border: '#2a3140', text: '#eef0f5', textDim: '#a1a9ba', textFaint: '#667084', accent: '#f5b85b', accent2: '#f2705f', danger: '#ff7a7a', warn: '#f5b85b', ok: '#6fd39a', record: '#ff5a5f', chord: '#f5b85b' },
    light: { bg: '#f5f3ee', surface: '#ffffff', surface2: '#eeebe4', border: '#dfdad0', text: '#1c1b19', textDim: '#66625b', textFaint: '#a39e94', accent: '#c2761c', accent2: '#d4503c', danger: '#c43d3d', warn: '#b8730d', ok: '#2f8a4f', record: '#d93b3b', chord: '#a3501c' },
  },
  {
    id: 'paper',
    name: 'Paper',
    blurb: 'A well-used notebook. Cream pages, ink, terracotta.',
    radius: 0.32,
    density: 'comfortable',
    lyricFont: 'serif',
    displayFont: 'display',
    bgStyle: 'solid',
    surfaceStyle: 'outline',
    light: { bg: '#f6f0e2', surface: '#fffbf2', surface2: '#f0e7d3', border: '#e0d4b8', text: '#2a2418', textDim: '#6f6552', textFaint: '#a89d86', accent: '#b4532a', accent2: '#d98a3d', danger: '#b3372f', warn: '#b8730d', ok: '#4a7d3a', record: '#c8372d', chord: '#9a4520' },
    dark: { bg: '#1a1612', surface: '#231e18', surface2: '#2d261e', border: '#3a3228', text: '#f1e9d8', textDim: '#b3a68f', textFaint: '#7a6f5c', accent: '#e0905a', accent2: '#f0b35c', danger: '#ef7a70', warn: '#f0b35c', ok: '#8fc07a', record: '#ef5a50', chord: '#e8a15f' },
  },
  {
    id: 'neon',
    name: 'Neon',
    blurb: 'After hours. Electric violet into cyan.',
    radius: 0.85,
    density: 'comfortable',
    lyricFont: 'grotesk',
    displayFont: 'grotesk',
    bgStyle: 'solid',
    surfaceStyle: 'soft',
    dark: { bg: '#0a0920', surface: '#12113a', surface2: '#1b1950', border: '#2c2a6b', text: '#eeeaff', textDim: '#a9a5d6', textFaint: '#6b68a8', accent: '#8b6cff', accent2: '#25d4f2', danger: '#ff6b8b', warn: '#ffc857', ok: '#4de3a0', record: '#ff3d7f', chord: '#25d4f2' },
    light: { bg: '#f3f1ff', surface: '#ffffff', surface2: '#ebe8ff', border: '#d6d0f5', text: '#1a1640', textDim: '#5d5890', textFaint: '#9b97c9', accent: '#5b3df5', accent2: '#0a9db8', danger: '#d12e5a', warn: '#b57a00', ok: '#13966a', record: '#e0245e', chord: '#0a7f96' },
  },
  {
    id: 'sunrise',
    name: 'Sunrise',
    blurb: 'Warm and friendly. Coral to gold, handwritten lines.',
    radius: 0.9,
    density: 'roomy',
    lyricFont: 'hand',
    displayFont: 'display',
    bgStyle: 'solid',
    surfaceStyle: 'soft',
    light: { bg: '#fff3ea', surface: '#ffffff', surface2: '#ffeadb', border: '#f5d3bd', text: '#2b1b16', textDim: '#7a5a4d', textFaint: '#b99a8b', accent: '#f0553a', accent2: '#ff9f43', danger: '#c43d3d', warn: '#c27a0a', ok: '#2f8f5a', record: '#e03a3a', chord: '#c9411f' },
    dark: { bg: '#1e1219', surface: '#281821', surface2: '#35202c', border: '#4a2d3b', text: '#ffe9dc', textDim: '#d1a99a', textFaint: '#8d6a64', accent: '#ff7a59', accent2: '#ffb04a', danger: '#ff8a80', warn: '#ffb04a', ok: '#86d6a0', record: '#ff5a5a', chord: '#ffb04a' },
  },
  {
    id: 'forest',
    name: 'Forest',
    blurb: 'Quiet and green. Moss, sage and a touch of gold.',
    radius: 0.5,
    density: 'comfortable',
    lyricFont: 'serif',
    displayFont: 'serif',
    bgStyle: 'solid',
    surfaceStyle: 'soft',
    dark: { bg: '#0c1411', surface: '#121d18', surface2: '#1a2a23', border: '#254035', text: '#e8f1ec', textDim: '#9db8ab', textFaint: '#5f7d6f', accent: '#7fd6a4', accent2: '#d6c36b', danger: '#ff8a80', warn: '#e9c46a', ok: '#7fd6a4', record: '#ff6b6b', chord: '#d6c36b' },
    light: { bg: '#f0f5ee', surface: '#fbfdf9', surface2: '#e6efe3', border: '#cfdccb', text: '#17261d', textDim: '#566b5d', textFaint: '#92a798', accent: '#23794c', accent2: '#a98a1e', danger: '#b83b33', warn: '#9a7410', ok: '#2f8f5b', record: '#d03b3b', chord: '#7d6616' },
  },
  {
    id: 'mono',
    name: 'Mono',
    blurb: 'Black, white, typewriter. Nothing but the words.',
    radius: 0.1,
    density: 'compact',
    lyricFont: 'mono',
    displayFont: 'mono',
    bgStyle: 'solid',
    surfaceStyle: 'outline',
    dark: { bg: '#000000', surface: '#0f0f0f', surface2: '#1a1a1a', border: '#2e2e2e', text: '#f5f5f5', textDim: '#a3a3a3', textFaint: '#666666', accent: '#ffffff', accent2: '#bdbdbd', danger: '#ff6b6b', warn: '#ffd166', ok: '#7ddf8b', record: '#ff4d4d', chord: '#ffffff' },
    light: { bg: '#ffffff', surface: '#ffffff', surface2: '#f0f0f0', border: '#d4d4d4', text: '#0a0a0a', textDim: '#5c5c5c', textFaint: '#9a9a9a', accent: '#0a0a0a', accent2: '#525252', danger: '#c62828', warn: '#a86500', ok: '#1b7f3b', record: '#d32f2f', chord: '#0a0a0a' },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    blurb: 'Deep water and sea glass. Calm teal with a coral spark.',
    radius: 0.7,
    density: 'comfortable',
    lyricFont: 'sans',
    displayFont: 'grotesk',
    bgStyle: 'solid',
    surfaceStyle: 'soft',
    dark: { bg: '#07141c', surface: '#0d1f2a', surface2: '#142a38', border: '#1f3a4b', text: '#e8f4f8', textDim: '#9bb7c4', textFaint: '#5f7d8b', accent: '#3fd0c9', accent2: '#ff8a6b', danger: '#ff7a7a', warn: '#f5c05b', ok: '#6fd39a', record: '#ff5a5f', chord: '#5fe0d8' },
    light: { bg: '#eef6f7', surface: '#ffffff', surface2: '#e2eef0', border: '#cfdfe2', text: '#0f2229', textDim: '#4b6570', textFaint: '#8aa1aa', accent: '#0a7a78', accent2: '#d9573b', danger: '#c43d3d', warn: '#a86b0d', ok: '#2f8a4f', record: '#d93b3b', chord: '#08706e' },
  },
  {
    id: 'rose',
    name: 'Rose',
    blurb: 'Soft blush and wine. Romantic, a little dramatic.',
    radius: 0.8,
    density: 'comfortable',
    lyricFont: 'serif',
    displayFont: 'display',
    bgStyle: 'solid',
    surfaceStyle: 'soft',
    dark: { bg: '#170b10', surface: '#22121a', surface2: '#2e1924', border: '#432433', text: '#fbeef3', textDim: '#c7a3b2', textFaint: '#86677a', accent: '#ff7aa8', accent2: '#ffb37a', danger: '#ff8080', warn: '#f5c05b', ok: '#7fd3a0', record: '#ff5a6e', chord: '#ff9cbd' },
    light: { bg: '#fbf1f3', surface: '#ffffff', surface2: '#f5e3e8', border: '#ead0d8', text: '#2c1119', textDim: '#6e4a56', textFaint: '#a88894', accent: '#b02a5c', accent2: '#c9623a', danger: '#b3372f', warn: '#a86b0d', ok: '#2f7d4a', record: '#c8372d', chord: '#9c2552' },
  },
  {
    id: 'studio',
    name: 'Studio',
    blurb: 'Mixing desk. Charcoal panels, VU-meter green and amber.',
    radius: 0.25,
    density: 'compact',
    lyricFont: 'grotesk',
    displayFont: 'grotesk',
    bgStyle: 'solid',
    surfaceStyle: 'outline',
    dark: { bg: '#111312', surface: '#191c1a', surface2: '#212522', border: '#2f3531', text: '#eaf0ec', textDim: '#a2ada6', textFaint: '#67716b', accent: '#7be08a', accent2: '#f5c05b', danger: '#ff7a7a', warn: '#f5c05b', ok: '#7be08a', record: '#ff5a5f', chord: '#f5c05b' },
    light: { bg: '#f2f3f1', surface: '#ffffff', surface2: '#e6e8e4', border: '#d3d7d1', text: '#151816', textDim: '#545b56', textFaint: '#959c97', accent: '#1f7a35', accent2: '#a86b0d', danger: '#c43d3d', warn: '#a86b0d', ok: '#1f7a35', record: '#d93b3b', chord: '#8a560a' },
  },
  {
    id: 'ember',
    name: 'Ember',
    blurb: 'Campfire glow. Burnt orange on smoky brown.',
    radius: 0.55,
    density: 'comfortable',
    lyricFont: 'serif',
    displayFont: 'display',
    bgStyle: 'solid',
    surfaceStyle: 'soft',
    dark: { bg: '#140d09', surface: '#1f1510', surface2: '#2a1d16', border: '#3e2b20', text: '#f8ece3', textDim: '#c2a896', textFaint: '#85705f', accent: '#ff8a3d', accent2: '#ffcf5c', danger: '#ff7a70', warn: '#ffcf5c', ok: '#8fd08a', record: '#ff5a4f', chord: '#ffab6b' },
    light: { bg: '#faf2ea', surface: '#fffaf5', surface2: '#f1e4d7', border: '#e4d1bf', text: '#2a1a10', textDim: '#6b5243', textFaint: '#a68e7c', accent: '#b3501a', accent2: '#a8700a', danger: '#b3372f', warn: '#a86b0d', ok: '#3f7a35', record: '#c8372d', chord: '#9a4515' },
  },
  {
    id: 'lavender',
    name: 'Lavender',
    blurb: 'Dusk and lilac. Gentle, dreamy, easy on the eyes.',
    radius: 0.9,
    density: 'roomy',
    lyricFont: 'sans',
    displayFont: 'display',
    bgStyle: 'solid',
    surfaceStyle: 'soft',
    dark: { bg: '#110e1a', surface: '#1a1626', surface2: '#241f34', border: '#352e4a', text: '#f1edfb', textDim: '#b3aacb', textFaint: '#766d8f', accent: '#b69cff', accent2: '#7fd6ff', danger: '#ff8080', warn: '#f5c05b', ok: '#7fd3a0', record: '#ff5a6e', chord: '#c9b5ff' },
    light: { bg: '#f5f2fb', surface: '#ffffff', surface2: '#ebe5f6', border: '#dbd2ec', text: '#1d1830', textDim: '#5b5275', textFaint: '#9a92b1', accent: '#6a45c9', accent2: '#2f7fb0', danger: '#b3372f', warn: '#a86b0d', ok: '#2f7d4a', record: '#c8372d', chord: '#5b38b5' },
  },
  {
    id: 'slate',
    name: 'Slate',
    blurb: 'Clean and professional. Cool greys with a bright blue.',
    radius: 0.4,
    density: 'compact',
    lyricFont: 'sans',
    displayFont: 'sans',
    bgStyle: 'solid',
    surfaceStyle: 'flat',
    dark: { bg: '#0f1216', surface: '#171b21', surface2: '#20252d', border: '#2d343e', text: '#eef1f5', textDim: '#a3acb9', textFaint: '#667080', accent: '#5aa2ff', accent2: '#8b7bff', danger: '#ff7a7a', warn: '#f5c05b', ok: '#6fd39a', record: '#ff5a5f', chord: '#7ab6ff' },
    light: { bg: '#f4f6f8', surface: '#ffffff', surface2: '#e9edf1', border: '#d6dce3', text: '#12171d', textDim: '#4f5966', textFaint: '#939ca8', accent: '#1f5fbf', accent2: '#5a4bd1', danger: '#c43d3d', warn: '#a86b0d', ok: '#2f8a4f', record: '#d93b3b', chord: '#1a54aa' },
  },
];

/**
 * Quiet looks are built from a recipe: a page colour and one accent for each of
 * dark and light. Panels, borders and text are mixed from the page, and every
 * colour is pushed until it meets the same contrast rules as the hand-tuned looks.
 */
interface QuietSide {
  bg: string;
  accent: string;
}
function quietColors({ bg, accent }: QuietSide, dark: boolean): LookColors {
  const ink = dark ? '#ffffff' : '#000000';
  const surface = mix(bg, ink, dark ? 0.04 : 0.025);
  const surface2 = mix(bg, ink, dark ? 0.085 : 0.06);
  const both = (c: string, min: number) => ensureContrast(ensureContrast(c, surface, min), bg, min);
  const text = both(mix(bg, ink, dark ? 0.9 : 0.88), 7.2);
  // a filled button's label is near-black on dark looks and white on light ones
  const acc = ensureContrast(accent, dark ? '#16151a' : '#ffffff', 4.7);
  return {
    bg,
    surface,
    surface2,
    border: mix(bg, ink, dark ? 0.15 : 0.12),
    text,
    textDim: both(mix(text, bg, 0.36), 4.7),
    textFaint: mix(text, bg, 0.58),
    accent: acc,
    accent2: mix(acc, bg, 0.3),
    danger: both(dark ? '#e08a84' : '#a8463e', 3.2),
    warn: both(dark ? '#d9b46e' : '#8a6418', 3.2),
    ok: both(dark ? '#8fbf98' : '#3d6e47', 3.2),
    record: dark ? '#e0716b' : '#b8433b',
    chord: acc,
  };
}
function quiet(id: string, name: string, blurb: string, fonts: [FontKey, FontKey], radius: number, dark: QuietSide, light: QuietSide, surfaceStyle: SurfaceStyle = 'flat'): Look {
  return { id, name, blurb, radius, density: 'comfortable', lyricFont: fonts[0], displayFont: fonts[1], bgStyle: 'solid', surfaceStyle, muted: true, dark: quietColors(dark, true), light: quietColors(light, false) };
}

LOOKS.push(
  quiet('fog', 'Fog', 'Cool grey and slate blue. Nothing shouts.', ['sans', 'sans'], 0.45, { bg: '#15171a', accent: '#9fb3c8' }, { bg: '#eef0f2', accent: '#4a6178' }),
  quiet('sand', 'Sand', 'Warm beige and soft clay, like an old notebook.', ['serif', 'serif'], 0.4, { bg: '#1a1714', accent: '#d2a77f' }, { bg: '#f1ebe1', accent: '#8a5a35' }, 'outline'),
  quiet('sage', 'Sage', 'Dusty green, quiet and easy on tired eyes.', ['sans', 'serif'], 0.5, { bg: '#141815', accent: '#a3bfa4' }, { bg: '#ecefe8', accent: '#4d6b50' }),
  quiet('clay', 'Clay', 'Muted terracotta on warm stone.', ['serif', 'display'], 0.45, { bg: '#1a1513', accent: '#d49a85' }, { bg: '#f2e9e4', accent: '#9a4f3a' }),
  quiet('ink', 'Ink', 'Navy ink on plain paper.', ['serif', 'serif'], 0.25, { bg: '#10141c', accent: '#93a4c7' }, { bg: '#f3f4f6', accent: '#2f4370' }, 'outline'),
  quiet('dusk', 'Dusk', 'Faded mauve, the hour after sunset.', ['sans', 'display'], 0.6, { bg: '#18141a', accent: '#c2a6c0' }, { bg: '#f1ecf0', accent: '#6f4a6c' }),
  quiet('olive', 'Olive', 'Olive and parchment. Earthy and still.', ['serif', 'grotesk'], 0.35, { bg: '#161711', accent: '#bcb886' }, { bg: '#efefe4', accent: '#626030' }),
  quiet('stone', 'Stone', 'Warm grey all the way through.', ['sans', 'grotesk'], 0.3, { bg: '#171716', accent: '#b8b2a7' }, { bg: '#efeeeb', accent: '#5f5a52' }),
  quiet('plum', 'Plum', 'Soft plum on a dark, quiet page.', ['serif', 'display'], 0.55, { bg: '#1a1218', accent: '#c99ab5' }, { bg: '#f4ecf1', accent: '#7a3c60' }),
  quiet('harbor', 'Harbor', 'Grey-teal water on an overcast day.', ['sans', 'grotesk'], 0.45, { bg: '#121819', accent: '#8fbcbc' }, { bg: '#eaf0f0', accent: '#2f6566' }),
  quiet('chalk', 'Chalk', 'Almost no colour. Grey on white or charcoal.', ['grotesk', 'grotesk'], 0.2, { bg: '#1b1b1d', accent: '#c9c9c9' }, { bg: '#fafaf8', accent: '#3a3a3a' }, 'outline'),
  quiet('moss', 'Moss', 'Deep, soft green. A walk in the woods.', ['serif', 'serif'], 0.5, { bg: '#121611', accent: '#98b48a' }, { bg: '#edf1ea', accent: '#44633a' }),
  quiet('charcoal', 'Charcoal', 'Charcoal with one quiet amber.', ['sans', 'display'], 0.4, { bg: '#121212', accent: '#d9ad72' }, { bg: '#ededed', accent: '#7e5320' }),
  quiet('linen', 'Linen', 'Off-white linen with faded lilac.', ['sans', 'serif'], 0.55, { bg: '#19171a', accent: '#b5a6d6' }, { bg: '#f7f4ef', accent: '#5e4f8a' }),
  quiet('denim', 'Denim', 'Washed-out blue, like a favourite jacket.', ['sans', 'grotesk'], 0.4, { bg: '#11151b', accent: '#8eaed6' }, { bg: '#ecf0f5', accent: '#2e5584' }),
  quiet('oat', 'Oat', 'Oat and honey. Warm and soft.', ['hand', 'display'], 0.6, { bg: '#1a1815', accent: '#cdb98a' }, { bg: '#f5f0e6', accent: '#7a6428' }),
);

export const DEFAULT_LOOK = 'midnight';
export const lookById = (id: string | null | undefined): Look => LOOKS.find((l) => l.id === id) ?? LOOKS[0];

/** Accent choices offered in the customiser (the look's own accent is always the first choice). */
export const ACCENT_SWATCHES = ['#f5b85b', '#f2705f', '#ff4d8d', '#c06bff', '#8b6cff', '#4d8dff', '#25d4f2', '#3ddc97', '#9ad94a', '#f0d24a', '#ff9f43', '#e8e8ea'];
