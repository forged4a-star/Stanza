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
