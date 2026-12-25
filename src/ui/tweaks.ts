/** What a person sets for the whole app, on top of each world's background: accent and type. */
import { isHex } from './color';
import { FONT_FAMILIES, type FontKey } from './fontFamilies';

export interface Tweaks {
  accent?: string;
  lyricFont?: FontKey;
  displayFont?: FontKey;
  lyricSize?: number;
  lineSpacing?: number;
}

export const ACCENT_SWATCHES = ['#f5b85b', '#f2705f', '#ff4d8d', '#c06bff', '#8b6cff', '#4d8dff', '#25d4f2', '#3ddc97', '#9ad94a', '#f0d24a', '#ff9f43', '#e8e8ea'];

/** Saved tweaks may be from an older version: keep only what is valid. */
export function cleanTweaks(raw: unknown): Tweaks {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  return {
    ...(typeof o.accent === 'string' && isHex(o.accent) && { accent: o.accent.startsWith('#') ? o.accent : '#' + o.accent }),
    ...(typeof o.lyricFont === 'string' && o.lyricFont in FONT_FAMILIES && { lyricFont: o.lyricFont as FontKey }),
    ...(typeof o.displayFont === 'string' && o.displayFont in FONT_FAMILIES && { displayFont: o.displayFont as FontKey }),
    ...(num(o.lyricSize) && { lyricSize: o.lyricSize as number }),
    ...(num(o.lineSpacing) && { lineSpacing: o.lineSpacing as number }),
  };
}
