/** Each song's band: the feel, the energy of each part, and the mixer. */
import type { Section, SongDoc } from '../model';
import { ENERGIES, FEELS, type Energy, type Feel } from './grooves';
import { INSTRUMENTS, type Instrument } from '../audio/synth';

export type BandPart = 'drums' | 'bass' | 'chords';
export const BAND_PARTS: BandPart[] = ['drums', 'bass', 'chords'];

export interface BandSettings {
  feel: Feel;
  /** by section id; a part without one gets its default */
  energy: Record<string, Energy>;
  mute: Record<BandPart, boolean>;
  /** 0..1 */
  level: Record<BandPart, number>;
  chordSound: Instrument;
}

const SOUNDS: Instrument[] = INSTRUMENTS.map((i) => i.id);

/** a part's energy from its intensity when set, else from its kind */
export function defaultEnergy(s: Pick<Section, 'kind' | 'intensity'>): Energy {
  if (typeof s.intensity === 'number') return s.intensity < 0.34 ? 'low' : s.intensity < 0.67 ? 'mid' : 'high';
  const k = s.kind.toLowerCase();
  if (k === 'chorus' || k === 'hook' || k === 'refrain') return 'high';
  if (k === 'intro' || k === 'outro') return 'low';
  return 'mid';
}

export function defaultBand(doc: SongDoc): BandSettings {
  const energy: Record<string, Energy> = {};
  for (const s of doc.sections) energy[s.id] = defaultEnergy(s);
  return { feel: 'pop', energy, mute: { drums: false, bass: false, chords: false }, level: { drums: 0.8, bass: 0.75, chords: 0.7 }, chordSound: 'acoustic' };
}

export const energyFor = (s: Pick<Section, 'id' | 'kind' | 'intensity'>, b: BandSettings): Energy => b.energy[s.id] ?? defaultEnergy(s);

export function parseBand(raw: unknown): BandSettings {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rec = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const energy: Record<string, Energy> = {};
  for (const [k, v] of Object.entries(rec(o.energy))) if (ENERGIES.includes(v as Energy)) energy[k] = v as Energy;
  const m = rec(o.mute);
  const l = rec(o.level);
  const lvl = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d);
  return {
    feel: FEELS.includes(o.feel as Feel) ? (o.feel as Feel) : 'pop',
    energy,
    mute: { drums: m.drums === true, bass: m.bass === true, chords: m.chords === true },
    level: { drums: lvl(l.drums, 0.8), bass: lvl(l.bass, 0.75), chords: lvl(l.chords, 0.7) },
    chordSound: SOUNDS.includes(o.chordSound as Instrument) ? (o.chordSound as Instrument) : 'acoustic',
  };
}
