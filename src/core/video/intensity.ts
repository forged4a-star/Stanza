/**
 * Intensity: a 0–100 slider per line (with a per-word override) saying how
 * hard the music hits there. It drives a small, fixed set of effects in three
 * bands, kept in one table so later versions can add more.
 */
import type { VideoProject } from './types';

export type Band = 'low' | 'mid' | 'max';

export const bandOf = (v: number): Band => (v <= 30 ? 'low' : v <= 70 ? 'mid' : 'max');

export interface Effects {
  /** how clips change: slow cuts, cuts on the beat, or rapid-fire bursts */
  cut: 'slow' | 'beat' | 'burst';
  /** crossfade between clips, seconds (0 = hard cut) */
  crossfade: number;
  textWeight: 1 | 2 | 3;
  textScale: number;
  /** zoom punch on accented words */
  punch: boolean;
  /** screen shake, pixels */
  shake: number;
  /** white flash on the hit word */
  flash: boolean;
}

const TABLE: Record<Band, Effects> = {
  low: { cut: 'slow', crossfade: 0.4, textWeight: 1, textScale: 1, punch: false, shake: 0, flash: false },
  mid: { cut: 'beat', crossfade: 0, textWeight: 2, textScale: 1.1, punch: true, shake: 0, flash: false },
  max: { cut: 'burst', crossfade: 0, textWeight: 3, textScale: 1.25, punch: true, shake: 18, flash: true },
};

export const effectsFor = (v: number): Effects => ({ ...TABLE[bandOf(v)] });

export const DEFAULT_INTENSITY = 40;

/** The word's own intensity if set, else its line's, else the default. */
export function intensityOf(p: VideoProject, lineId: string, word?: number): number {
  if (word !== undefined) {
    const w = p.words.find((x) => x.lineId === lineId && x.word === word);
    if (w?.intensity !== undefined) return w.intensity;
  }
  return p.lines.find((l) => l.lineId === lineId)?.intensity ?? DEFAULT_INTENSITY;
}
