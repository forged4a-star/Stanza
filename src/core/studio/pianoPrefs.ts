import { cleanGrid, freshGrid, type Grid } from './loop';
import { T } from './theory';

export type KeyLabels = 'names' | 'degrees' | 'typing' | 'none';
export interface PianoPrefs {
  /** pitch class of the scale's root */
  root: number;
  scale: string;
  labels: KeyLabels;
  /** notes stay down until pressed again */
  hold: boolean;
  /** keys outside the scale make no sound */
  lock: boolean;
  grid: Grid;
  /** the grid plays over the chord loop */
  backing: boolean;
  chords: ChordLoop;
  /** how tall the keys are, as a share of the window; 0 picks a good height */
  tall: number;
  /** the narrowest a white key may be */
  wide: number;
}
export const KEY_WIDTHS = [26, 32, 38, 48, 60, 76];
/** Chords found on the pads, before they belong to a song. */
export interface ChordLoop {
  /** scale step and type ("5:7"), so a change of key carries them along */
  c: string[];
  bpm: number;
  sevenths: boolean;
  /** tapping a pad adds it */
  add: boolean;
  /** eighth notes each chord lasts */
  len: 4 | 8 | 16;
  bass: boolean;
  drums: boolean;
}
const LOOP: ChordLoop = { c: [], bpm: 100, sevenths: false, add: true, len: 8, bass: true, drums: true };
export const PIANO_DEFAULTS: PianoPrefs = { root: 0, scale: 'chromatic', labels: 'names', hold: false, lock: false, grid: freshGrid(), backing: false, chords: LOOP, tall: 0, wide: 38 };

const CHORD = /^(b|#)?[1-7]:(.+)$/;
function cleanLoop(raw: unknown): ChordLoop {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ChordLoop>;
  return {
    c: (Array.isArray(r.c) ? r.c : []).filter((x) => typeof x === 'string' && T.CHORDS.some((q) => q.id === CHORD.exec(x)?.[2])).slice(0, 64),
    bpm: typeof r.bpm === 'number' && Number.isFinite(r.bpm) ? Math.min(300, Math.max(30, Math.round(r.bpm))) : LOOP.bpm,
    sevenths: r.sevenths === true,
    add: r.add !== false,
    len: r.len === 4 || r.len === 16 ? r.len : 8,
    bass: r.bass !== false,
    drums: r.drums !== false,
  };
}

export function cleanPiano(raw: unknown): PianoPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<PianoPrefs>;
  return {
    root: Number.isInteger(r.root) && r.root! >= 0 && r.root! < 12 ? r.root! : 0,
    scale: T.SCALES.some((s) => s.id === r.scale) ? r.scale! : 'chromatic',
    labels: ['names', 'degrees', 'typing', 'none'].includes(r.labels as string) ? r.labels! : 'names',
    hold: r.hold === true,
    lock: r.lock === true,
    grid: cleanGrid(r.grid),
    backing: r.backing === true,
    chords: cleanLoop(r.chords),
    tall: typeof r.tall === 'number' && r.tall > 0 ? Math.min(0.6, r.tall) : 0,
    wide: KEY_WIDTHS.includes(r.wide as number) ? r.wide! : 38,
  };
}
