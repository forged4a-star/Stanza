import { createContext, useContext, useMemo } from 'react';
import { useColorScheme, type TextStyle } from 'react-native';
import { backgroundOf, useBackgrounds } from '../store/backgrounds';
import { useSettings } from '../store/settings';
import { themeFromBackground, type Theme } from './themeEngine';

export type { Theme, PaletteName } from './themeEngine';

/** Whose background to draw with: a world's id or 'learn'. Null = the world in use. */
export const ThemeScope = createContext<string | null>(null);

/** True on pages meant for the night: dark unless the app is set to light. */
export const NightScope = createContext(false);

export function useIsDark(): boolean {
  const night = useContext(NightScope);
  const pref = useSettings((s) => s.theme);
  const system = useColorScheme();
  return pref === 'dark' || (pref === 'system' && (night || system === 'dark'));
}

/** The theme the app draws with: it follows the background of the world you are in. */
export function useTheme(): Theme {
  const own = useContext(ThemeScope);
  const world = useSettings((s) => s.world);
  const bg = useBackgrounds((s) => backgroundOf(s.by, own ?? world));
  const custom = useSettings((s) => s.custom);
  const palette = useSettings((s) => s.palette);
  const dark = useIsDark();
  return useMemo(() => themeFromBackground(bg, dark, custom, palette), [bg, dark, custom, palette]);
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 18, pill: 999 };
/** minimum touch target */
export const TAP = 48;
export const font = {
  lyric: 19,
  lyricLine: 30,
  body: 16,
  small: 13,
  tiny: 11,
  title: 24,
};

/** The text style every lyric line must use (typeface, size, line height), so the editor and its overlay always line up. */
export const lyricText = (t: Theme) => ({ fontFamily: t.lyric.fontFamily, fontSize: t.lyric.fontSize, lineHeight: t.lyric.lineHeight });

/** Heading text in the chosen display typeface (or bold system text). */
export const displayText = (t: Theme, size: number): TextStyle =>
  // the line height leaves room for tall letters, so nothing is clipped at the top of a heading, or the tail of a y or g at the bottom
  t.fonts.displayBold ? { fontFamily: t.fonts.displayBold, fontWeight: 'normal', fontSize: size, lineHeight: Math.round(size * 1.42) } : { fontWeight: '700', fontSize: size, lineHeight: Math.round(size * 1.42) };
