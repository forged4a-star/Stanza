/**
 * Spelled music theory: a G flat and an F sharp stay different things, which
 * notation, lessons and chord naming need. Song chords use core/music/theory.
 */
import { impl } from './theoryImpl';

/** l: letter 0-6 (C-B), a: accidental, o: octave */
export interface Spelled {
  l: number;
  a: number;
  o: number;
}
export interface ScaleInfo {
  id: string;
  name: string;
  degs: string[];
  mood: string;
}
export interface ChordInfo extends ScaleInfo {
  sym: string;
}
export interface Detected {
  kind: 'note' | 'interval' | 'chord' | 'cluster';
  title: string;
  sub: string;
  notes: Spelled[];
  root?: Spelled;
  q?: string;
  degs?: string[];
}
export interface TokenChord {
  root: Spelled;
  q: string;
  tok: string;
  sym: string;
  notes: Spelled[];
}

interface Theory {
  LET: string;
  TUNING: number[];
  INTERVALS: { id: string; name: string; d: string; semis: number }[];
  SCALES: ScaleInfo[];
  CHORDS: ChordInfo[];
  MAJOR_KEYS: string[];
  MINOR_KEYS: string[];
  DIATONIC: Record<'major' | 'minor', { tri: string[]; sev: string[]; extra: [string, string][] }>;
  mod(n: number, m: number): number;
  parse(s: string): Spelled;
  midi(n: Spelled): number;
  pc(n: Spelled): number;
  name(n: Spelled, octave?: boolean | number): string;
  add(n: Spelled, degree: string): Spelled;
  prettyDeg(d: string): string;
  bestRoot(pc: number, degs?: string[], octave?: number): Spelled;
  fromMidi(m: number): Spelled;
  scale(id: string): ScaleInfo;
  chord(id: string): ChordInfo;
  symbol(root: Spelled, q: string): string;
  notesOf(root: Spelled, degs: string[]): Spelled[];
  invert(notes: Spelled[], n: number): Spelled[];
  smooth(root: Spelled, q: string, prev?: Spelled[] | null, lo?: number, hi?: number): Spelled[];
  detect(midis: number[]): Detected | null;
  sig(root: Spelled, minor?: boolean): number;
  sigLetters(n: number): number[];
  roman(tok: string, minorKey?: boolean): string;
  tokChord(key: Spelled, tok: string): TokenChord;
}

export const T = impl as unknown as Theory;

/** A chord symbol the song side reads ("Bb", "F#m7b5"), from the pretty one ("B♭", "F♯m7♭5"). */
export function plainSymbol(sym: string): string {
  return sym.replace(/♭/g, 'b').replace(/♯/g, '#').replace(/°/g, 'dim').replace(/m\(maj7\)/, 'mMaj7').replace(/\+$/, 'aug');
}
