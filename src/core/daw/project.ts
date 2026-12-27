/**
 * A studio session: tracks of clips on a timeline, for one song.
 *
 * Time is counted in steps (a sixteenth of a 4/4 bar), so everything stays on
 * its beat when the tempo changes. Only the inside of a recording is in
 * seconds: how far in it starts and how much of it is heard.
 */
import { INSTRUMENTS, type Instrument } from '../audio/synth';
import { arrange } from '../band/arrange';
import { DRUM_KINDS } from '../band/drums';
import type { BandSettings } from '../band/settings';
import { sectionDisplayNames, type SongDoc } from '../model';
import { unroll } from '../song/repeats';
import { newId } from '../util/id';

export type Sound = Instrument | 'bass';
export const SOUNDS: { id: Sound; label: string }[] = [...INSTRUMENTS, { id: 'bass', label: 'Bass' }];
export type TrackKind = 'audio' | 'synth' | 'drums';

export interface DawNote {
  id: string;
  /** MIDI pitch; on a drum track, which drum (its place in DRUM_KINDS) */
  p: number;
  /** steps from the start of the clip's notes */
  s: number;
  l: number;
  /** 0 to 1 */
  v: number;
}
interface ClipBase {
  id: string;
  name: string;
  /** where it sits on the timeline, in steps */
  at: number;
}
export interface AudioClip extends ClipBase {
  kind: 'audio';
  file: string;
  /** seconds into the recording where the clip starts, and how many are heard */
  from: number;
  dur: number;
  /** the whole recording, seconds */
  full: number;
  gain: number;
  fadeIn: number;
  fadeOut: number;
}
export interface NoteClip extends ClipBase {
  kind: 'notes';
  /** steps heard, starting `from` steps into its notes */
  len: number;
  from: number;
  notes: DawNote[];
}
export type Clip = AudioClip | NoteClip;

export interface Track {
  id: string;
  name: string;
  kind: TrackKind;
  sound: Sound;
  color: string;
  /** 0 to 1.25; 1 leaves it as it is */
  vol: number;
  /** -1 left, 1 right */
  pan: number;
  mute: boolean;
  solo: boolean;
  /** dB */
  low: number;
  mid: number;
  high: number;
  /** 0 to 1 */
  squeeze: number;
  reverb: number;
  echo: number;
  clips: Clip[];
}
export interface Marker {
  id: string;
  sectionId: string | null;
  name: string;
  at: number;
  len: number;
}
export interface Project {
  v: 1;
  bpm: number;
  sig: [number, number];
  tracks: Track[];
  markers: Marker[];
  loop: { on: boolean; a: number; b: number };
  click: boolean;
  countIn: boolean;
  master: number;
  /** steps; 0 = free */
  snap: number;
}

export const COLORS = ['#ffb454', '#6cc5ff', '#8ee08a', '#ff8f8f', '#c7a6ff', '#ffd86b', '#6be0cf', '#ff9fd0'];
export const stepSec = (p: Pick<Project, 'bpm'>) => 60 / p.bpm / 4;
export const barSteps = (p: Pick<Project, 'sig'>) => (p.sig[0] * 16) / p.sig[1];
export const beatSteps = (p: Pick<Project, 'sig'>) => 16 / p.sig[1];
export const clipLen = (c: Clip, p: Pick<Project, 'bpm'>) => (c.kind === 'notes' ? c.len : c.dur / stepSec(p));
export const clipEnd = (c: Clip, p: Pick<Project, 'bpm'>) => c.at + clipLen(c, p);
export const snapTo = (x: number, snap: number) => (snap > 0 ? Math.round(x / snap) * snap : x);

/** Where the last sound ends, in steps. */
export const songEnd = (p: Project) => p.tracks.reduce((m, t) => t.clips.reduce((n, c) => Math.max(n, clipEnd(c, p)), m), 0);

/** "5.2.1": bar, beat, sixteenth. */
export function barBeat(p: Project, step: number): string {
  const x = Math.max(0, Math.floor(step + 1e-6));
  const bar = barSteps(p);
  const beat = beatSteps(p);
  return `${Math.floor(x / bar) + 1}.${Math.floor((x % bar) / beat) + 1}.${Math.floor((x % bar) % beat) + 1}`;
}

export function newTrack(kind: TrackKind, n: number, over: Partial<Track> = {}): Track {
  const name = kind === 'audio' ? 'Audio' : kind === 'drums' ? 'Drums' : 'Keys';
  return { id: newId(), name, kind, sound: 'piano', color: COLORS[n % COLORS.length], vol: 0.8, pan: 0, mute: false, solo: false, low: 0, mid: 0, high: 0, squeeze: 0, reverb: 0, echo: 0, clips: [], ...over };
}
export const emptyProject = (bpm = 90, sig: [number, number] = [4, 4]): Project => ({ v: 1, bpm, sig, tracks: [], markers: [], loop: { on: false, a: 0, b: (sig[0] * 16) / sig[1] * 4 }, click: false, countIn: true, master: 0.9, snap: 4 });

// ------------------------------------------------------------------ editing (every edit returns a new project)

export const patchTrack = (p: Project, id: string, x: Partial<Track>): Project => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? { ...t, ...x } : t)) });
export const addTrack = (p: Project, t: Track): Project => ({ ...p, tracks: [...p.tracks, t] });
export const removeTrack = (p: Project, id: string): Project => ({ ...p, tracks: p.tracks.filter((t) => t.id !== id) });
export function moveTrack(p: Project, id: string, by: number): Project {
  const i = p.tracks.findIndex((t) => t.id === id);
  const k = Math.max(0, Math.min(p.tracks.length - 1, i + by));
  if (i < 0 || i === k) return p;
  const tracks = [...p.tracks];
  tracks.splice(k, 0, tracks.splice(i, 1)[0]);
  return { ...p, tracks };
}
export function findClip(p: Project, id: string | null): { track: Track; clip: Clip } | null {
  for (const track of p.tracks) for (const clip of track.clips) if (clip.id === id) return { track, clip };
  return null;
}
export const patchClip = (p: Project, id: string, fn: (c: Clip) => Clip): Project => ({
  ...p,
  tracks: p.tracks.map((t) => (t.clips.some((c) => c.id === id) ? { ...t, clips: t.clips.map((c) => (c.id === id ? fn(c) : c)) } : t)),
});
export const addClip = (p: Project, trackId: string, c: Clip): Project => ({ ...p, tracks: p.tracks.map((t) => (t.id === trackId ? { ...t, clips: [...t.clips, c] } : t)) });
export const removeClips = (p: Project, ids: string[]): Project => ({ ...p, tracks: p.tracks.map((t) => (t.clips.some((c) => ids.includes(c.id)) ? { ...t, clips: t.clips.filter((c) => !ids.includes(c.id)) } : t)) });

/** Whether a clip may sit on a track: recordings on audio tracks, drum hits on drums, notes on instruments. */
export const fits = (from: Track, to: Track) => from.kind === to.kind;

/** Slide clips along by `by` steps and, when they all fit there, `rows` tracks down. */
export function moveClips(p: Project, ids: string[], by: number, rows = 0): Project {
  const picked = p.tracks.flatMap((t, i) => t.clips.filter((c) => ids.includes(c.id)).map((c) => ({ c, i })));
  if (!picked.length) return p;
  const shift = Math.max(by, -Math.min(...picked.map((x) => x.c.at)));
  const ok = picked.every((x) => p.tracks[x.i + rows] && fits(p.tracks[x.i], p.tracks[x.i + rows]));
  const down = ok ? rows : 0;
  return {
    ...p,
    tracks: p.tracks.map((t, k) => {
      const stay = t.clips.filter((c) => !ids.includes(c.id));
      const come = picked.filter((x) => x.i + down === k).map((x) => ({ ...x.c, at: x.c.at + shift }));
      return come.length || stay.length !== t.clips.length ? { ...t, clips: [...stay, ...come] } : t;
    }),
  };
}

const MIN_LEN = 0.25;
/** Drag an end of a clip to `at`. A recording can't grow past what was recorded. */
export function trimClip(p: Project, id: string, end: 'start' | 'end', at: number): Project {
  const sec = stepSec(p);
  return patchClip(p, id, (c) => {
    if (end === 'end') {
      const len = Math.max(MIN_LEN, at - c.at);
      return c.kind === 'notes' ? { ...c, len } : { ...c, dur: Math.min(c.full - c.from, len * sec) };
    }
    const stop = clipEnd(c, p);
    const to = Math.max(0, Math.min(at, stop - MIN_LEN));
    if (c.kind === 'notes') {
      const by = Math.max(to - c.at, -c.from);
      return { ...c, at: c.at + by, from: c.from + by, len: c.len - by };
    }
    const by = Math.max((to - c.at) * sec, -c.from);
    return { ...c, at: c.at + by / sec, from: c.from + by, dur: c.dur - by };
  });
}

/** Cut clips in two at `at`; the ones it doesn't cross are left as they are. */
export function splitClips(p: Project, ids: string[], at: number): Project {
  const sec = stepSec(p);
  return {
    ...p,
    tracks: p.tracks.map((t) => {
      if (!t.clips.some((c) => ids.includes(c.id))) return t;
      return {
        ...t,
        clips: t.clips.flatMap((c): Clip[] => {
          const into = at - c.at;
          if (!ids.includes(c.id) || into < MIN_LEN || into > clipLen(c, p) - MIN_LEN) return [c];
          if (c.kind === 'audio') return [{ ...c, dur: into * sec, fadeOut: 0 }, { ...c, id: newId(), at, from: c.from + into * sec, dur: c.dur - into * sec, fadeIn: 0 }];
          return [{ ...c, len: into }, { ...c, id: newId(), at, from: c.from + into, len: c.len - into, notes: c.notes.map((n) => ({ ...n, id: newId() })) }];
        }),
      };
    }),
  };
}

/** Copies go right after the originals. Returns the new clips' ids too. */
export function repeatClips(p: Project, ids: string[]): { p: Project; ids: string[] } {
  const all = p.tracks.flatMap((t) => t.clips.filter((c) => ids.includes(c.id)));
  if (!all.length) return { p, ids: [] };
  const from = Math.min(...all.map((c) => c.at));
  const bar = barSteps(p);
  // whole bars when it is close to that, so a loop stays in time
  const span = Math.max(...all.map((c) => clipEnd(c, p))) - from;
  const by = Math.abs(span - Math.round(span / bar) * bar) < 0.05 * bar ? Math.max(bar, Math.round(span / bar) * bar) : Math.ceil(span / beatSteps(p) - 1e-6) * beatSteps(p);
  const made: string[] = [];
  const copy = (c: Clip): Clip => {
    const id = newId();
    made.push(id);
    return c.kind === 'notes' ? { ...c, id, at: c.at + by, notes: c.notes.map((n) => ({ ...n, id: newId() })) } : { ...c, id, at: c.at + by };
  };
  return { p: { ...p, tracks: p.tracks.map((t) => (t.clips.some((c) => ids.includes(c.id)) ? { ...t, clips: [...t.clips, ...t.clips.filter((c) => ids.includes(c.id)).map(copy)] } : t)) }, ids: made };
}

export const setNotes = (p: Project, id: string, fn: (n: DawNote[]) => DawNote[]): Project => patchClip(p, id, (c) => (c.kind === 'notes' ? { ...c, notes: fn(c.notes) } : c));

/** Put notes on the nearest `grid`. */
export const quantize = (notes: DawNote[], grid: number): DawNote[] => notes.map((n) => ({ ...n, s: Math.max(0, snapTo(n.s, grid)), l: Math.max(grid, snapTo(n.l, grid)) }));

/** The notes of a clip that are heard, in timeline steps. */
export function heard(c: NoteClip): { p: number; v: number; at: number; end: number }[] {
  const out = [];
  for (const n of c.notes) {
    const s = n.s - c.from;
    if (s < -1e-6 || s >= c.len - 1e-6) continue;
    out.push({ p: n.p, v: n.v, at: c.at + s, end: c.at + Math.min(c.len, s + n.l) });
  }
  return out;
}

/** Tracks that sound: with any solo on, only those. */
export const audible = (p: Project): Track[] => {
  const solo = p.tracks.some((t) => t.solo);
  return p.tracks.filter((t) => !t.mute && (!solo || t.solo));
};

// ------------------------------------------------------------------ from a song

/** The song with every part at least as long as its words need: a bar a line, in fours, when it has no chords. */
function withBars(doc: SongDoc): SongDoc {
  return {
    ...doc,
    sections: doc.sections.map((s) => {
      if (s.bars.length) return s;
      const lines = s.lines.filter((l) => l.text.trim()).length;
      return { ...s, bars: Array.from({ length: Math.max(4, Math.ceil(lines / 4) * 4) }, () => ({ chords: [] })) };
    }),
  };
}

/** Where each part of the song falls on the timeline. */
export function markersOf(doc: SongDoc): Marker[] {
  const full = unroll(withBars(doc));
  const names = sectionDisplayNames(doc.sections);
  const bar = (doc.song.timeSig[0] * 16) / doc.song.timeSig[1];
  let at = 0;
  return full.sections.map((s, i) => {
    const len = s.bars.length * bar;
    const m = { id: newId(), sectionId: doc.sections[i].id, name: names[i], at, len };
    at += len;
    return m;
  });
}

/** A backing band from the song's chords, one clip for each part, all of it editable. */
export function bandTracks(doc: SongDoc, band: BandSettings, n = 0): Track[] {
  const full = withBars(doc);
  const a = arrange(full, band);
  const names = sectionDisplayNames(doc.sections);
  const sec = stepSec({ bpm: Math.max(30, Math.min(300, doc.song.bpm || 90)) });
  const step = (t: number) => Math.round((t / sec) * 1000) / 1000;
  const clips = <E extends { time: number }>(list: E[], note: (e: E) => Omit<DawNote, 'id' | 's'>): NoteClip[] =>
    a.parts.flatMap((part, i) => {
      const notes = list.filter((e) => e.time >= part.start - 1e-6 && e.time < part.end - 1e-6).map((e) => ({ ...note(e), id: newId(), s: Math.max(0, step(e.time - part.start)) }));
      return notes.length ? [{ id: newId(), kind: 'notes' as const, name: names[i], at: step(part.start), len: step(part.end - part.start), from: 0, notes }] : [];
    });
  const tracks = [
    newTrack('drums', n, { name: 'Drums', vol: band.level.drums, clips: clips(a.drums, (d) => ({ p: DRUM_KINDS.indexOf(d.kind), l: 1, v: Math.min(1, d.gain) })) }),
    newTrack('synth', n + 1, { name: 'Bass', sound: 'bass', vol: band.level.bass, clips: clips(a.bass, (b) => ({ p: b.midi, l: Math.max(0.5, step(b.dur)), v: b.gain })) }),
    newTrack('synth', n + 2, { name: 'Chords', sound: band.chordSound, vol: band.level.chords, clips: clips(a.chords, (c) => ({ p: c.midi, l: Math.max(0.5, step(c.dur)), v: Math.min(1, c.gain) })) }),
  ];
  const tune = unroll(full);
  const lead = a.parts.flatMap((part, i): NoteClip[] => {
    const m = tune.sections[i].melody;
    return m.length ? [{ id: newId(), kind: 'notes', name: names[i], at: step(part.start), len: step(part.end - part.start), from: 0, notes: m.map((x) => ({ id: newId(), p: x.pitch, s: x.start, l: x.length, v: 0.8 })) }] : [];
  });
  if (lead.length) tracks.push(newTrack('synth', n + 3, { name: 'Melody', sound: 'epiano', clips: lead }));
  return tracks.filter((t) => t.clips.length);
}

// ------------------------------------------------------------------ reading what was saved

const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
const str = (v: unknown, or: string) => (typeof v === 'string' ? v : or);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const FAR = 1e5;

function cleanClip(c: Record<string, unknown>): Clip | null {
  const base = { id: str(c.id, '') || newId(), name: str(c.name, ''), at: num(c.at, 0, FAR, 0) };
  if (c.kind === 'audio') {
    if (typeof c.file !== 'string' || !c.file) return null;
    const full = num(c.full, 0.01, 36000, 0.01);
    const from = num(c.from, 0, full, 0);
    return { ...base, kind: 'audio', file: c.file, full, from, dur: num(c.dur, 0.01, full - from || 0.01, full - from || 0.01), gain: num(c.gain, 0, 4, 1), fadeIn: num(c.fadeIn, 0, 60, 0), fadeOut: num(c.fadeOut, 0, 60, 0) };
  }
  if (c.kind !== 'notes') return null;
  return { ...base, kind: 'notes', len: num(c.len, MIN_LEN, FAR, 16), from: num(c.from, 0, FAR, 0), notes: list(c.notes).map((n) => ({ id: str(n.id, '') || newId(), p: Math.round(num(n.p, 0, 127, 60)), s: num(n.s, 0, FAR, 0), l: num(n.l, 0.05, FAR, 1), v: num(n.v, 0, 1, 0.8) })) };
}
export function cleanProject(raw: unknown): Project | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const sig = Array.isArray(r.sig) && [2, 4, 8, 16].includes(r.sig[1] as number) ? ([Math.round(num(r.sig[0], 1, 16, 4)), r.sig[1] as number] as [number, number]) : ([4, 4] as [number, number]);
  const fresh = emptyProject(num(r.bpm, 30, 300, 90), sig);
  const loop = (r.loop && typeof r.loop === 'object' ? r.loop : {}) as Record<string, unknown>;
  const a = num(loop.a, 0, FAR, 0);
  const b = num(loop.b, 0, FAR, fresh.loop.b);
  return {
    ...fresh,
    tracks: list(r.tracks).map((t, i) => {
      const kind = ['audio', 'synth', 'drums'].includes(t.kind as string) ? (t.kind as TrackKind) : 'audio';
      return {
        ...newTrack(kind, i),
        id: str(t.id, '') || newId(),
        name: str(t.name, 'Track'),
        sound: SOUNDS.some((s) => s.id === t.sound) ? (t.sound as Sound) : 'piano',
        color: /^#[0-9a-f]{6}$/i.test(str(t.color, '')) ? (t.color as string) : COLORS[i % COLORS.length],
        vol: num(t.vol, 0, 1.25, 0.8),
        pan: num(t.pan, -1, 1, 0),
        mute: t.mute === true,
        solo: t.solo === true,
        low: num(t.low, -18, 18, 0),
        mid: num(t.mid, -18, 18, 0),
        high: num(t.high, -18, 18, 0),
        squeeze: num(t.squeeze, 0, 1, 0),
        reverb: num(t.reverb, 0, 1, 0),
        echo: num(t.echo, 0, 1, 0),
        clips: list(t.clips).flatMap((c) => cleanClip(c) ?? []).filter((c) => (c.kind === 'audio') === (kind === 'audio')),
      };
    }),
    markers: list(r.markers).map((m) => ({ id: str(m.id, '') || newId(), sectionId: typeof m.sectionId === 'string' ? m.sectionId : null, name: str(m.name, ''), at: num(m.at, 0, FAR, 0), len: num(m.len, 1, FAR, 64) })),
    loop: { on: loop.on === true && b > a, a, b: b > a ? b : a + barSteps(fresh) },
    click: r.click === true,
    countIn: r.countIn !== false,
    master: num(r.master, 0, 1.25, 0.9),
    snap: num(r.snap, 0, 64, 4),
  };
}
