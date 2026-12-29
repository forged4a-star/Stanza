/** Which section (or the whole song) is playing, and which bar is sounding. */
import { create } from 'zustand';
import { startTransport, stopTransport } from '../../audio/engine';
import { PATTERNS } from '../../core/audio/patterns';
import { customPatternId, type CustomStrum } from '../../core/audio/strums';
import type { ChordBar, SongDoc } from '../../core/model';
import { sectionSteps, unroll } from '../../core/song/repeats';
import { useSettings } from '../../store/settings';
import { useSong } from '../../store/song';

interface PlayerState {
  playing: boolean;
  /** 'song' or a section id */
  scope: string | null;
  sectionId: string | null;
  bar: number | null;
  loop: boolean;
}

export const usePlayer = create<PlayerState>(() => ({ playing: false, scope: null, sectionId: null, bar: null, loop: true }));

/** Things that must reset when playback is stopped or replaced by something else (the practice loop). */
export const playerStopHooks = new Set<() => void>();

/** Melody notes of the given sections as timed events (seconds), for playing along with chords. */
export function melodyEvents(doc: SongDoc, sectionIds: string[]) {
  const [beats, unit] = doc.song.timeSig;
  const step = (60 / doc.song.bpm) * (4 / unit) / 4;
  const out: { time: number; midi: number; dur: number }[] = [];
  let offset = 0;
  for (const s of doc.sections) {
    if (!sectionIds.includes(s.id)) continue;
    for (const n of s.melody) out.push({ time: (offset + n.start) * step, midi: n.pitch, dur: n.length * step });
    offset += Math.max(sectionSteps(s, doc.song.timeSig), s.bars.length * ((beats * 16) / unit));
  }
  return out;
}

/** The rhythm the open song uses: its own, or the one last chosen. */
export function currentPattern(): string {
  const { pattern, customStrums } = useSettings.getState();
  const feel = useSong.getState().doc?.song.feel;
  const known = feel && (PATTERNS.some((p) => p.id === feel) || customStrums.some((c) => customPatternId(c) === feel));
  return known ? feel : pattern;
}
export function usePattern(): string {
  useSettings((s) => s.pattern);
  useSong((s) => s.doc?.song.feel);
  return currentPattern();
}
/** choosing a rhythm in a song keeps it with the song */
export function choosePattern(id: string) {
  useSettings.getState().set({ pattern: id });
  if (useSong.getState().doc) useSong.getState().setMeta({ feel: id });
}

export function playScope(
  scope: string,
  opts: {
    melody?: boolean;
    bars?: ChordBar[];
    pattern?: string;
    customStrums?: CustomStrum[];
    loop?: boolean;
    /** play this section's melody over the given chords */
    melodyOf?: string;
    /** play at this tempo instead of the song's (the song itself is not changed) */
    bpm?: number;
    metronome?: boolean;
    /** with `bars`: show the playhead in this section's chord grid, the first bar being bar `offset` */
    highlight?: { sectionId: string; offset: number };
    /** called when a run that does not loop reaches its end; it must start the next run or call stopPlayer */
    onEnd?: () => void;
    /** set by the practice loop itself, so it does not cancel itself */
    keepHooks?: boolean;
  } = {}
) {
  const written = useSong.getState().doc;
  if (!written) return;
  // practising a slice of a part goes over it once
  const doc = opts.bars ? written : unroll(written);
  if (!opts.keepHooks) for (const h of playerStopHooks) h();
  const settings = useSettings.getState();
  const sections = scope === 'song' ? doc.sections.filter((s) => s.bars.length || s.melody.length) : doc.sections.filter((s) => s.id === scope);
  // map flat bar index → section, so the playhead can show in the right grid
  const map: { sectionId: string; bar: number }[] = [];
  const bars: ChordBar[] = opts.bars ?? [];
  if (!opts.bars) {
    const barSteps = (doc.song.timeSig[0] * 16) / doc.song.timeSig[1];
    for (const s of sections) {
      const n = Math.max(s.bars.length, Math.ceil(sectionSteps(s, doc.song.timeSig) / barSteps));
      // the playhead goes back to the first bar each time round
      const one = written.sections.find((x) => x.id === s.id)!;
      const once = Math.max(1, sectionSteps(one, doc.song.timeSig) / barSteps);
      for (let i = 0; i < n; i++) {
        bars.push(s.bars[i] ?? { chords: [] });
        map.push({ sectionId: s.id, bar: i % once });
      }
    }
  }
  const extra = opts.melodyOf ? melodyEvents(doc, [opts.melodyOf]) : opts.melody !== false && !opts.bars ? melodyEvents(doc, sections.map((s) => s.id)) : [];
  const { loop } = usePlayer.getState();
  const sched = startTransport(bars, {
    bpm: opts.bpm ?? doc.song.bpm,
    timeSig: doc.song.timeSig,
    pattern: opts.pattern ?? currentPattern(),
    customStrums: opts.customStrums ?? settings.customStrums,
    instrument: settings.instrument,
    metronome: opts.metronome ?? settings.metronome,
    loop: opts.loop ?? (opts.bars ? false : loop),
    capo: doc.song.capo,
    smooth: settings.smooth,
    extra,
    onBar: (i) => usePlayer.setState({ bar: map[i]?.bar ?? (opts.highlight ? opts.highlight.offset + i : i), sectionId: map[i]?.sectionId ?? opts.highlight?.sectionId ?? null }),
    onEnd: () => (opts.onEnd ? opts.onEnd() : usePlayer.setState({ playing: false, scope: null, bar: null, sectionId: null })),
  });
  usePlayer.setState({ playing: !!sched, scope, bar: null, sectionId: null });
}

export function stopPlayer() {
  for (const h of playerStopHooks) h();
  stopTransport();
  usePlayer.setState({ playing: false, scope: null, bar: null, sectionId: null });
}

export function togglePlay(scope: string) {
  const s = usePlayer.getState();
  if (s.playing && s.scope === scope) stopPlayer();
  else playScope(scope);
}
