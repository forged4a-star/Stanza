/**
 * A lyric video ("edit"): which part of a song, which sound, when each word
 * is sung, how it looks and moves, and which clips play behind it. Saved on
 * its own, so the song itself is never changed by making a video.
 */
import { newId } from '../util/id';

export type Entrance = 'pop' | 'slide' | 'type' | 'fade' | 'bounce';
export type Accent = 'grow' | 'shake' | 'glow' | 'flash' | 'alone';
export type LookId = 'bold' | 'clean' | 'hand' | 'mono' | 'big';
export type Background = 'clips' | 'green' | 'black' | 'transparent';

export const ENTRANCES: Entrance[] = ['pop', 'slide', 'type', 'fade', 'bounce'];
export const ACCENTS: Accent[] = ['grow', 'shake', 'glow', 'flash', 'alone'];
export const LOOK_IDS: LookId[] = ['bold', 'clean', 'hand', 'mono', 'big'];
export const BACKGROUNDS: Background[] = ['clips', 'green', 'black', 'transparent'];

/** When one word is sung, in seconds from the start of the chosen sound. */
export interface WordTiming {
  lineId: string;
  word: number;
  start: number;
  end: number;
}

export interface LineState {
  lineId: string;
  /** the line's words when it was timed, to notice later edits */
  text: string;
  entrance?: Entrance;
  /** 0..100 */
  intensity?: number;
  /** no timing yet (not heard in the take, or edited since) */
  untimed?: boolean;
  /** 0..1 how sure the timing is */
  confidence?: number;
}

export interface WordState {
  lineId: string;
  word: number;
  accent?: Accent;
  /** 0..100, overrides the line's */
  intensity?: number;
}

/** From this time on, the whole video uses this look. */
export interface Shift {
  at: number;
  look: LookId;
}

export interface ClipRef {
  id: string;
  kind: 'video' | 'photo';
  /** storage key understood by src/video/media */
  file: string;
  /** seconds (0 for photos) */
  duration: number;
  pinnedLineId?: string;
  /** the file could not be found or read */
  missing?: boolean;
}

export interface SoundRef {
  kind: 'take' | 'file';
  recordingId?: string;
  /** audio storage key */
  file: string;
  /** the part used, in seconds of the file */
  start: number;
  end: number;
}

export interface VideoProject {
  id: string;
  songId: string;
  title: string;
  sectionIds: string[];
  sound: SoundRef | null;
  timings: WordTiming[];
  lines: LineState[];
  words: WordState[];
  look: LookId;
  shifts: Shift[];
  clips: ClipRef[];
  cutMode: 'lines' | 'bars';
  barsPerCut: 1 | 2;
  /** seconds: where the first beat falls (bars mode) */
  beatOffset: number;
  bpm: number | null;
  /** keeps "random" clip start points the same between preview and export */
  seed: number;
  background: Background;
  createdAt: number;
  updatedAt: number;
}

export const MAX_SECONDS = 90;
export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;

export function newProject(songId: string, title: string, now = Date.now()): VideoProject {
  return {
    id: newId(),
    songId,
    title,
    sectionIds: [],
    sound: null,
    timings: [],
    lines: [],
    words: [],
    look: 'bold',
    shifts: [],
    clips: [],
    cutMode: 'lines',
    barsPerCut: 2,
    beatOffset: 0,
    bpm: null,
    seed: Math.floor(Math.random() * 2 ** 31),
    background: 'clips',
    createdAt: now,
    updatedAt: now,
  };
}

const clampIntensity = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : undefined);
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const pick = <T>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

/** Read a saved project, filling anything an older version did not store and clamping values. Null if it is not a project. */
export function parseProject(json: string): VideoProject | null {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || typeof raw.songId !== 'string') return null;
  const base = newProject(raw.songId, typeof raw.title === 'string' ? raw.title : '', 0);
  return {
    ...base,
    id: raw.id,
    sectionIds: arr<string>(raw.sectionIds).filter((x) => typeof x === 'string'),
    sound: raw.sound && typeof raw.sound === 'object' ? (raw.sound as SoundRef) : null,
    timings: arr<WordTiming>(raw.timings),
    lines: arr<LineState>(raw.lines).map((l) => ({ ...l, intensity: clampIntensity(l.intensity) })),
    words: arr<WordState>(raw.words).map((w) => ({ ...w, intensity: clampIntensity(w.intensity) })),
    look: pick(raw.look, LOOK_IDS, 'bold'),
    shifts: arr<Shift>(raw.shifts).filter((s) => LOOK_IDS.includes(s.look)),
    clips: arr<ClipRef>(raw.clips),
    cutMode: pick(raw.cutMode, ['lines', 'bars'] as const, 'lines'),
    barsPerCut: raw.barsPerCut === 1 ? 1 : 2,
    beatOffset: typeof raw.beatOffset === 'number' ? raw.beatOffset : 0,
    bpm: typeof raw.bpm === 'number' ? raw.bpm : null,
    seed: typeof raw.seed === 'number' ? raw.seed : base.seed,
    background: pick(raw.background, BACKGROUNDS, 'clips'),
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : 0,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
  };
}
