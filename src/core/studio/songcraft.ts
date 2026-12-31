/** The songwriting track: 59 lessons in five levels, which one is next, and where each drill is done. */
import type { Lesson } from './content';
import data from './content/songcraft.json';
import type { Studio } from './progress';

/** what a drill opens; the ones for a song ask which song first */
export type Tool = 'song' | 'song-write' | 'overview' | 'energy' | 'feeling' | 'contrast' | 'versions' | 'arrange' | 'sound' | 'music' | 'takes' | 'melody' | 'band' | 'autopsy' | 'draft' | 'inbox' | 'record' | 'loop' | 'study' | 'library' | 'cast' | 'story' | 'new';

export interface Source {
  for: string;
  label: 'Research' | 'Taught by pros' | 'One person’s view';
  title: string;
  who: string;
  url: string;
}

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
  /** the last drill of a level */
  project?: 1;
  /** where what it says comes from, by topic */
  sources?: Source[];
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

const drilled = (s: Studio, l: CraftLesson) => !l.project || !!s.drills[l.id];
/** the quiz is passed and, for a level's project, the drill is done too */
export const craftFull = (s: Studio, l: CraftLesson) => !!s.done[l.id] && drilled(s, l);
export const craftDone = (s: Studio, from = SONGCRAFT) => from.filter((l) => s.done[l.id]).length;
export const nextCraft = (s: Studio, from = SONGCRAFT): CraftLesson | null => from.find((l) => !craftFull(s, l)) ?? null;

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
