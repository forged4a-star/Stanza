/**
 * The whole song as band events: each part with chords, end to end, at the
 * song's tempo. Drums follow the feel and the part's energy (a crash opens a
 * high part, a fill leads into the next part), the bass follows the chord
 * roots, and the chords are strummed harder as the energy rises.
 */
import { unroll } from '../song/repeats';
import type { MixNote } from '../audio/mixdown';
import { buildSchedule, type PatternId } from '../audio/patterns';
import type { SongDoc } from '../model';
import { bassLine, type BassNote } from './bass';
import type { DrumKind } from './drums';
import { FILL, GROOVES, type Energy } from './grooves';
import { energyFor, type BandSettings } from './settings';

export interface DrumHit {
  time: number;
  kind: DrumKind;
  gain: number;
}

export interface Arrangement {
  length: number;
  barTimes: number[];
  parts: { sectionId: string; start: number; end: number; energy: Energy }[];
  drums: DrumHit[];
  bass: BassNote[];
  chords: MixNote[];
}

const PATTERN: Record<Energy, PatternId> = { low: 'block', mid: 'strum-pop', high: 'strum-folk' };
const DRUM_GAIN: Record<keyof (typeof GROOVES)['pop']['low'], number> = { kick: 1, snare: 0.85, hat: 0.4, open: 0.45 };

export function arrange(song: SongDoc, band: BandSettings, opts: { sectionIds?: string[] } = {}): Arrangement {
  const doc = unroll(song);
  const bpm = Math.max(30, Math.min(300, doc.song.bpm || 90));
  const [beats, unit] = doc.song.timeSig;
  const beat = (60 / bpm) * (4 / unit);
  const barLen = beats * beat;
  const stepLen = beat / 4;
  const steps = Math.min(16, Math.round(barLen / stepLen));
  const sections = doc.sections.filter((s) => s.bars.length && (!opts.sectionIds || opts.sectionIds.includes(s.id)));

  const out: Arrangement = { length: 0, barTimes: [], parts: [], drums: [], bass: [], chords: [] };
  let t = 0;
  sections.forEach((sec, si) => {
    const energy = energyFor(sec, band);
    const groove = GROOVES[band.feel][energy];
    const start = t;
    const lastBar = sec.bars.length - 1;
    const fillHere = si < sections.length - 1 && energy !== 'low';
    sec.bars.forEach((bar, bi) => {
      const t0 = start + bi * barLen;
      out.barTimes.push(t0);
      for (let s = 0; s < steps; s++) {
        const at = t0 + s * stepLen;
        if (fillHere && bi === lastBar && s >= 12) continue;
        for (const kind of ['kick', 'snare', 'hat', 'open'] as const) {
          const v = groove[kind][s];
          if (v > 0) out.drums.push({ time: at, kind, gain: v * DRUM_GAIN[kind] });
        }
      }
      if (fillHere && bi === lastBar) for (const f of FILL) if (f.step < steps) out.drums.push({ time: t0 + f.step * stepLen, kind: f.kind, gain: f.gain });
      for (const b of bassLine(bar.chords, energy, barLen)) out.bass.push({ ...b, time: t0 + b.time });
    });
    if (energy === 'high') out.drums.push({ time: start, kind: 'crash', gain: 0.7 });
    const sched = buildSchedule(sec.bars, { bpm, timeSig: doc.song.timeSig, pattern: PATTERN[energy], instrument: band.chordSound, metronome: false, capo: doc.song.capo });
    for (const n of sched.notes) out.chords.push({ time: start + n.time, midi: n.midi, gain: n.vel, dur: n.dur, inst: band.chordSound });
    t = start + sec.bars.length * barLen;
    out.parts.push({ sectionId: sec.id, start, end: t, energy });
  });
  out.length = t;
  out.drums.sort((a, b) => a.time - b.time);
  out.chords.sort((a, b) => a.time - b.time);
  return out;
}
