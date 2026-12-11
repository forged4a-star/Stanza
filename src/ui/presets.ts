/**
 * UI presets: whole interface styles. A preset fixes the colours, type,
 * corners, line weight and the layouts of the screens that change shape.
 * Legacy is the app as it was before presets: the looks gallery, light or
 * dark, and every tweak (see looks.ts).
 */
import type { FontKey } from './fontFamilies';
import type { LookColors } from './looks';

export type WorldsLayout = 'posters' | 'cards' | 'editorial' | 'console';
export type WorldHomeLayout = 'tabs' | 'tiles' | 'editorial' | 'console';
export type ListLayout = 'edge' | 'cards';
export type BarLayout = 'full' | 'floating';
export type ShadowKind = 'none' | 'soft' | 'offset';
export type Halftone = 'off' | 'faint' | 'strong';

export interface PresetLayout {
  worlds: WorldsLayout;
  worldHome: WorldHomeLayout;
  lists: ListLayout;
  bar: BarLayout;
}

/** one accent per workspace */
export interface SpaceAccents {
  songs: string;
  story: string;
  comics: string;
}

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  /** the old interface: its own looks and light/dark setting */
  legacy?: boolean;
  dark: boolean;
  colors: LookColors;
  spaces: SpaceAccents;
  displayFont: FontKey;
  lyricFont: FontKey;
  /** small caps-style labels (section titles, captions) */
  labelFont: FontKey;
  /** 0 = square corners, 1 = very round */
  radius: number;
  /** rule and border weight in px */
  line: number;
  shadow: ShadowKind;
  halftone: Halftone;
  layout: PresetLayout;
}

const POSTER_COLORS: LookColors = {
  bg: '#111214',
  surface: '#16171a',
  surface2: '#1d1e22',
  border: '#2a2b30',
  text: '#e8e8ea',
  textDim: '#8a8d96',
  textFaint: '#5c5f67',
  accent: '#c9b38a',
  accent2: '#9fb0c9',
  danger: '#e07a7a',
  warn: '#d4a24c',
  ok: '#8fb39a',
  record: '#e05a5a',
  chord: '#c9b38a',
};


/** colours for a dark style from a few hand-picked tones */
const darkSet = (c: { bg: string; surface: string; surface2: string; border: string; text: string; dim: string; faint: string; accent: string; accent2: string }): LookColors => ({
  bg: c.bg,
  surface: c.surface,
  surface2: c.surface2,
  border: c.border,
  text: c.text,
  textDim: c.dim,
  textFaint: c.faint,
  accent: c.accent,
  accent2: c.accent2,
  danger: '#e58a80',
  warn: '#d9a95a',
  ok: '#8fbf9c',
  record: '#e5645c',
  chord: c.accent,
});

const lightSet = (c: { bg: string; surface: string; surface2: string; border: string; text: string; dim: string; faint: string; accent: string; accent2: string; chord: string }): LookColors => ({
  bg: c.bg,
  surface: c.surface,
  surface2: c.surface2,
  border: c.border,
  text: c.text,
  textDim: c.dim,
  textFaint: c.faint,
  accent: c.accent,
  accent2: c.accent2,
  danger: '#b3261e',
  warn: '#8a5a00',
  ok: '#1e6b3a',
  record: '#d1302a',
  chord: c.chord,
});

const POSTER_SPACES = { songs: '#c9b38a', story: '#9fb0c9', comics: '#c48a8a' };
const LAUNCHER = darkSet({ bg: '#101218', surface: '#171a23', surface2: '#1f2330', border: '#2b3040', text: '#eceef6', dim: '#9097ab', faint: '#5d6478', accent: '#8f9cff', accent2: '#c08cff' });
const PAPER = lightSet({ bg: '#fffdf7', surface: '#ffffff', surface2: '#f4f0e4', border: '#111111', text: '#111111', dim: '#4a463e', faint: '#8a8578', accent: '#ffd23f', accent2: '#5fd3ff', chord: '#8a5a00' });
const SOFT = lightSet({ bg: '#f6f5fb', surface: '#ffffff', surface2: '#eeecf7', border: '#e0ddee', text: '#1b1a24', dim: '#5b5870', faint: '#9a97ad', accent: '#5b4cf0', accent2: '#e06ab0', chord: '#4a3bd6' });
const INK_DARK = darkSet({ bg: '#141415', surface: '#1b1b1d', surface2: '#232326', border: '#f1ede4', text: '#f1ede4', dim: '#a8a397', faint: '#6e6a62', accent: '#ffd23f', accent2: '#5fd3ff' });

export const PRESETS: Preset[] = [
  {
    id: 'poster-tabs',
    name: 'Poster + Tabs',
    blurb: 'Muted dark, sand accent. World posters, then tabs. Square, edge to edge.',
    dark: true,
    colors: POSTER_COLORS,
    spaces: { songs: '#c9b38a', story: '#9fb0c9', comics: '#c48a8a' },
    displayFont: 'grotesk',
    lyricFont: 'sans',
    labelFont: 'mono',
    radius: 0,
    line: 1,
    shadow: 'none',
    halftone: 'faint',
    layout: { worlds: 'posters', worldHome: 'tabs', lists: 'edge', bar: 'full' },
  },
  {
    id: 'poster-grid',
    name: 'Poster Grid',
    blurb: 'Muted dark posters for worlds, then big tiles for Songs, Story and Comics.',
    dark: true,
    colors: POSTER_COLORS,
    spaces: POSTER_SPACES,
    displayFont: 'grotesk',
    lyricFont: 'sans',
    labelFont: 'mono',
    radius: 0,
    line: 1,
    shadow: 'none',
    halftone: 'faint',
    layout: { worlds: 'posters', worldHome: 'tiles', lists: 'edge', bar: 'full' },
  },
  {
    id: 'workspace-tabs',
    name: 'Workspace Tabs',
    blurb: 'Cool dark, like a desktop editor. Worlds as a list, then tabs.',
    dark: true,
    colors: darkSet({ bg: '#16171a', surface: '#1b1c20', surface2: '#222328', border: '#2c2e35', text: '#e6e7eb', dim: '#9195a1', faint: '#5f636e', accent: '#9aa6c9', accent2: '#8fb3ad' }),
    spaces: { songs: '#9aa6c9', story: '#8fb3ad', comics: '#c9a0a6' },
    displayFont: 'sans',
    lyricFont: 'sans',
    labelFont: 'mono',
    radius: 0.12,
    line: 1,
    shadow: 'none',
    halftone: 'off',
    layout: { worlds: 'cards', worldHome: 'tabs', lists: 'edge', bar: 'full' },
  },
  {
    id: 'editorial',
    name: 'Editorial',
    blurb: 'Warm dark, serif headings, numbered lists like a magazine contents page.',
    dark: true,
    colors: darkSet({ bg: '#141311', surface: '#1a1916', surface2: '#22201c', border: '#3a362f', text: '#e9e4d8', dim: '#a19a8a', faint: '#6c665a', accent: '#c9a96a', accent2: '#a3b18f' }),
    spaces: { songs: '#c9a96a', story: '#a3b18f', comics: '#c98f7a' },
    displayFont: 'display',
    lyricFont: 'serif',
    labelFont: 'sans',
    radius: 0,
    line: 1,
    shadow: 'none',
    halftone: 'off',
    layout: { worlds: 'editorial', worldHome: 'editorial', lists: 'edge', bar: 'full' },
  },
  {
    id: 'studio-console',
    name: 'Studio Console',
    blurb: 'All typewriter type, sage accent, boxed rows and progress bars. A mixing desk for words.',
    dark: true,
    colors: darkSet({ bg: '#0d0f0e', surface: '#121514', surface2: '#181c1a', border: '#2e3631', text: '#d5dcd5', dim: '#8c978e', faint: '#5a645d', accent: '#8fae97', accent2: '#c4b07a' }),
    spaces: { songs: '#8fae97', story: '#c4b07a', comics: '#b8897f' },
    displayFont: 'mono',
    lyricFont: 'mono',
    labelFont: 'mono',
    radius: 0,
    line: 1,
    shadow: 'none',
    halftone: 'off',
    layout: { worlds: 'console', worldHome: 'console', lists: 'edge', bar: 'full' },
  },
  {
    id: 'launcher',
    name: 'Launcher',
    blurb: 'Deep dark like a game launcher: glowing covers, big rounded tiles, a floating bar.',
    dark: true,
    colors: LAUNCHER,
    spaces: { songs: '#8f9cff', story: '#5fd3c4', comics: '#ff8fa3' },
    displayFont: 'grotesk',
    lyricFont: 'sans',
    labelFont: 'grotesk',
    radius: 0.7,
    line: 1,
    shadow: 'soft',
    halftone: 'off',
    layout: { worlds: 'cards', worldHome: 'tiles', lists: 'cards', bar: 'floating' },
  },
  {
    id: 'launcher-edge',
    name: 'Launcher Edge',
    blurb: 'The Launcher colours, square and full width.',
    dark: true,
    colors: LAUNCHER,
    spaces: { songs: '#8f9cff', story: '#5fd3c4', comics: '#ff8fa3' },
    displayFont: 'grotesk',
    lyricFont: 'sans',
    labelFont: 'grotesk',
    radius: 0,
    line: 1,
    shadow: 'none',
    halftone: 'off',
    layout: { worlds: 'posters', worldHome: 'tiles', lists: 'edge', bar: 'full' },
  },
  {
    id: 'ink-paper',
    name: 'Ink & Paper',
    blurb: 'Light paper, thick black rules, offset shadows and loud flat colour, like a zine.',
    dark: false,
    colors: PAPER,
    spaces: { songs: '#8a5a00', story: '#005f86', comics: '#b3261e' },
    displayFont: 'grotesk',
    lyricFont: 'sans',
    labelFont: 'mono',
    radius: 0.25,
    line: 3,
    shadow: 'offset',
    halftone: 'off',
    layout: { worlds: 'cards', worldHome: 'tiles', lists: 'cards', bar: 'full' },
  },
  {
    id: 'ink-paper-edge',
    name: 'Ink & Paper Edge',
    blurb: 'Ink & Paper with full-width rules instead of cards.',
    dark: false,
    colors: PAPER,
    spaces: { songs: '#8a5a00', story: '#005f86', comics: '#b3261e' },
    displayFont: 'grotesk',
    lyricFont: 'sans',
    labelFont: 'mono',
    radius: 0,
    line: 3,
    shadow: 'none',
    halftone: 'off',
    layout: { worlds: 'posters', worldHome: 'tabs', lists: 'edge', bar: 'full' },
  },
  {
    id: 'soft',
    name: 'Soft',
    blurb: 'Light and friendly: rounded floating cards, gentle colour, a floating bar.',
    dark: false,
    colors: SOFT,
    spaces: { songs: '#4a3bd6', story: '#0f6f8a', comics: '#b0306f' },
    displayFont: 'sans',
    lyricFont: 'sans',
    labelFont: 'sans',
    radius: 0.9,
    line: 1,
    shadow: 'soft',
    halftone: 'off',
    layout: { worlds: 'cards', worldHome: 'tiles', lists: 'cards', bar: 'floating' },
  },
  {
    id: 'soft-edge',
    name: 'Soft Edge',
    blurb: 'Soft colours with square full-width rows and a full bar.',
    dark: false,
    colors: SOFT,
    spaces: { songs: '#4a3bd6', story: '#0f6f8a', comics: '#b0306f' },
    displayFont: 'sans',
    lyricFont: 'sans',
    labelFont: 'sans',
    radius: 0,
    line: 1,
    shadow: 'none',
    halftone: 'off',
    layout: { worlds: 'cards', worldHome: 'tabs', lists: 'edge', bar: 'full' },
  },
  {
    id: 'ink-paper-dark',
    name: 'Ink & Paper Dark',
    blurb: 'The zine in the dark: cream rules on near-black, yellow, cyan and coral, halftone.',
    dark: true,
    colors: INK_DARK,
    spaces: { songs: '#ffd23f', story: '#5fd3ff', comics: '#ff7b6b' },
    displayFont: 'grotesk',
    lyricFont: 'sans',
    labelFont: 'mono',
    radius: 0,
    line: 2,
    shadow: 'offset',
    halftone: 'strong',
    layout: { worlds: 'posters', worldHome: 'tabs', lists: 'edge', bar: 'full' },
  },
  {
    id: 'graphite-amber',
    name: 'Graphite & Amber',
    blurb: 'Near-black with amber, sage and clay. Hairlines, nothing loud.',
    dark: true,
    colors: darkSet({ bg: '#121212', surface: '#171717', surface2: '#1e1e1d', border: '#2e2c29', text: '#ece8df', dim: '#98938a', faint: '#64605a', accent: '#d4a24c', accent2: '#8fa89a' }),
    spaces: { songs: '#d4a24c', story: '#8fa89a', comics: '#c48676' },
    displayFont: 'grotesk',
    lyricFont: 'sans',
    labelFont: 'mono',
    radius: 0,
    line: 1,
    shadow: 'none',
    halftone: 'faint',
    layout: { worlds: 'posters', worldHome: 'tabs', lists: 'edge', bar: 'full' },
  },
  {
    id: 'ink-slate',
    name: 'Ink & Slate',
    blurb: 'Cool charcoal with dusty blue, teal and rose.',
    dark: true,
    colors: darkSet({ bg: '#111318', surface: '#161921', surface2: '#1d2029', border: '#2a2e38', text: '#e6e8ee', dim: '#9399a8', faint: '#5f6574', accent: '#8e9bd6', accent2: '#7fb3b0' }),
    spaces: { songs: '#8e9bd6', story: '#7fb3b0', comics: '#c48a99' },
    displayFont: 'grotesk',
    lyricFont: 'sans',
    labelFont: 'mono',
    radius: 0,
    line: 1,
    shadow: 'none',
    halftone: 'faint',
    layout: { worlds: 'posters', worldHome: 'tabs', lists: 'edge', bar: 'full' },
  },
  {
    id: 'newsprint',
    name: 'Newsprint',
    blurb: 'Brown-black and cream with 2px rules, ochre, olive and brick. Strong halftone.',
    dark: true,
    colors: darkSet({ bg: '#17150f', surface: '#1d1a13', surface2: '#25211a', border: '#5b5242', text: '#ece3cf', dim: '#a59a83', faint: '#6e6553', accent: '#c49a4a', accent2: '#8f9a6a' }),
    spaces: { songs: '#c49a4a', story: '#9aa572', comics: '#c4735d' },
    displayFont: 'display',
    lyricFont: 'serif',
    labelFont: 'mono',
    radius: 0,
    line: 2,
    shadow: 'none',
    halftone: 'strong',
    layout: { worlds: 'posters', worldHome: 'tabs', lists: 'edge', bar: 'full' },
  },
  {
    id: 'legacy',
    name: 'Legacy',
    blurb: 'The app as it was: the looks gallery, light or dark, rounded cards.',
    legacy: true,
    dark: false,
    colors: POSTER_COLORS,
    spaces: { songs: '#c9b38a', story: '#9fb0c9', comics: '#c48a8a' },
    displayFont: 'display',
    lyricFont: 'sans',
    labelFont: 'sans',
    radius: 0.62,
    line: 1,
    shadow: 'soft',
    halftone: 'off',
    layout: { worlds: 'cards', worldHome: 'tiles', lists: 'cards', bar: 'full' },
  },
];

export const DEFAULT_PRESET = 'poster-tabs';
export const LEGACY_PRESET = 'legacy';

/** The build can start on another preset (the browser tests start on Legacy). */
// written out in full so the bundler can inline it
const envDefault: string | undefined = process.env.EXPO_PUBLIC_DEFAULT_PRESET;
export const START_PRESET = PRESETS.some((p) => p.id === envDefault) ? (envDefault as string) : DEFAULT_PRESET;

export const presetById = (id: string | null | undefined): Preset => PRESETS.find((p) => p.id === id) ?? PRESETS.find((p) => p.id === DEFAULT_PRESET)!;
