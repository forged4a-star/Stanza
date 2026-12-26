/** The songwriting track: 59 lessons in five levels, what is open, and where each drill is done. */
import type { Lesson } from './content';
import data from './content/songcraft.json';
import type { Studio } from './progress';

/** what a drill opens; the ones for a song ask which song first */
export type Tool = 'song' | 'song-write' | 'overview' | 'energy' | 'feeling' | 'contrast' | 'versions' | 'arrange' | 'sound' | 'music' | 'takes' | 'melody' | 'band' | 'autopsy' | 'draft' | 'inbox' | 'record' | 'loop' | 'study' | 'library' | 'cast' | 'story' | 'new';

export interface CraftLesson extends Omit<Lesson, 'body'> {
  /** "2.4" */
  no: string;
  /** [topic, what it is in a line or two] */
  covers: [string, string][];
  /** [artist, song, what to listen for] */
  listen: [string, string, string][];
  /** a guided listen, in order */
  steps?: string[];
  drill: string;
  tools: Tool[];
  /** lessons in the chord track worth having first */
  chords?: string[];
  /** the last drill of a level: the next level waits for it */
  project?: 1;
  /** no quiz: finishes itself when the work is there */
  finish?: 'autopsy' | 'capstone';
}

export const SONGCRAFT = data as unknown as CraftLesson[];
export const LEVELS: [string, string][] = [
  ['Foundations', 'Finish a simple, complete song'],
  ['Craft', 'Write lines and sections that work on purpose'],
  ['Listener psychology', 'Know why a song lands, and control it'],
  ['Advanced craft', 'Voice, character, the sound of words, whole albums'],
  ['Master class', 'Take whole songs apart, then your own'],
];
/** how many unfinished lessons you may leave behind you in a level */
const SKIP = 2;

const drilled = (s: Studio, l: CraftLesson) => !l.project || !!s.drills[l.id];
/** the quiz is passed and, for a level's project, the drill is done too */
export const craftFull = (s: Studio, l: CraftLesson) => !!s.done[l.id] && drilled(s, l);
export const craftDone = (s: Studio) => SONGCRAFT.filter((l) => s.done[l.id]).length;
export const nextCraft = (s: Studio): CraftLesson | null => SONGCRAFT.find((l) => !craftFull(s, l)) ?? null;

export function craftGate(s: Studio, l: CraftLesson): { open: boolean; why: string } {
  if (s.done[l.id]) return { open: true, why: '' };
  for (let u = 0; u < l.u; u++) {
    const level = SONGCRAFT.filter((x) => x.u === u);
    const left = level.filter((x) => !s.done[x.id]).length;
    if (left) return { open: false, why: `Finish level ${u + 1} first: ${left} ${left === 1 ? 'lesson' : 'lessons'} to go.` };
    const last = level[level.length - 1];
    if (!drilled(s, last)) return { open: false, why: `Do the drill in ${last.no}, “${last.t}”, to open this level.` };
  }
  const level = SONGCRAFT.filter((x) => x.u === l.u);
  const behind = level.slice(0, level.indexOf(l)).filter((x) => !s.done[x.id]);
  return behind.length > SKIP ? { open: false, why: `You can skip ahead by two. Finish ${behind[0].no}, “${behind[0].t}”, and this gets closer.` } : { open: true, why: '' };
}

/** Which part of a song a drill opens; null when it needs no song. */
const IN_SONG = ['song', 'song-write', 'overview', 'energy', 'feeling', 'contrast', 'versions', 'arrange', 'sound', 'music', 'takes', 'melody', 'band', 'autopsy'] as const;
export type SongTool = (typeof IN_SONG)[number];
export const songTool = (x: Tool): SongTool | null => IN_SONG.find((y) => y === x) ?? null;

export const TOOL_LABEL: Record<Tool, string> = {
  song: 'Song details and notes',
  'song-write': 'Open a song',
  overview: 'Section map',
  energy: 'Energy map',
  feeling: 'Section notes',
  contrast: 'Contrast meter',
  versions: 'Versions',
  arrange: 'Arrange sections',
  sound: 'Rhyme and sound colors',
  music: 'Chords and metronome',
  takes: 'Record a take',
  melody: 'Melody grid',
  band: 'Backing band',
  autopsy: 'Open the autopsy',
  draft: 'Draft page',
  inbox: 'Inbox',
  record: 'Record an idea',
  loop: 'Loop maker',
  study: 'Study shelf',
  library: 'Your songs',
  cast: 'Characters',
  story: 'Stories',
  new: 'New song',
};
