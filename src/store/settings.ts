/** App-wide preferences, persisted in the settings table. */
import { INSTRUMENTS, type Instrument } from '../core/audio/synth';
import { cleanPiano, PIANO_DEFAULTS, type PianoPrefs } from '../core/studio/pianoPrefs';
import type { BandPartId } from '../core/studio/band';
import { PLAYS } from '../core/studio/plays';
import { create } from 'zustand';
import { DEFAULT_SOUND_SETTINGS, type SoundMode } from '../core/phonetics/sound';
import { getDb } from '../db/client';
import * as repo from '../db/repo';
import { cleanTweaks, type Tweaks } from '../ui/tweaks';

export type ThemePref = 'system' | 'light' | 'dark';
export type { PaletteName } from '../ui/themeEngine';
import type { PaletteName } from '../ui/themeEngine';
import { defaultModules, normalizeModules, type ModulesLayout } from '../core/ui/modules';
import { OPEN_WORLD_ID } from '../core/worlds/resolve';
import { DEFAULT_LIBRARY, normalizeLibraryPrefs, type LibraryPrefs } from '../core/library/view';

export interface Settings {
  theme: ThemePref;
  /** accent and type, on top of each world's background */
  custom: Tweaks;
  /** margin: syllable counts per line */
  showSyllables: boolean;
  /** dots under strong/weak syllables */
  showStress: boolean;
  /** ABAB letters in the margin */
  showScheme: boolean;
  /** sound highlighting */
  highlight: boolean;
  soundModes: SoundMode[];
  sensitivity: number;
  scope: 'end' | 'all';
  palette: PaletteName;
  /** cliché and repetition flags */
  clicheFlags: boolean;
  /** singer's comfortable range, MIDI */
  vocalLow: number;
  vocalHigh: number;
  /** chord player instrument */
  instrument: Instrument;
  /** the piano: which scale it lights, what its keys say, and how it behaves */
  piano: PianoPrefs;
  /** prefer flats when spelling chords without a key */
  preferFlats: boolean;
  /** show a chord slot over every syllable (lines with chords always show theirs) */
  showChords: boolean;
  /** show chords as Roman numerals (needs a song key) */
  romanChords: boolean;
  /** chord player master volume, 0..1 */
  volume: number;
  /** smooth = deep output buffers (no crackle); fast = lowest latency */
  audioMode: 'smooth' | 'fast';
  /** lesson examples play chords a note at a time */
  arpeggio: boolean;
  /** chord player pattern and metronome */
  pattern: import('../core/audio/patterns').PatternId | string;
  /** strum patterns you made (the pattern id is `custom:<id>`) */
  customStrums: import('../core/audio/strums').CustomStrum[];
  metronome: boolean;
  /** chords change with the least hand movement: near voicings on keys, easy shapes on guitar */
  smooth: boolean;
  /** show the song as a chord sheet (chords over words) instead of the editor */
  chordSheet: boolean;
  /** show an idea of the day on the library screen */
  dailyIdea: boolean;
  /** the day (YYYY-MM-DD) the idea was put away for */
  ideaHiddenDay: string | null;
  /** the writing-rule card in play: which card, and 'song' or a section id */
  constraint: { id: string; scope: string } | null;
  /** guitar shapes: skip barre chords (beginner mode) */
  avoidBarres: boolean;
  /** lyric size in the chord sheet */
  sheetSize: number;
  /** stage view: pure black and white with yellow chords, for dark rooms */
  stageContrast: boolean;
  /** stage view: scroll along, or turn pages like a music stand */
  stageLayout: 'scroll' | 'pages';
  /** chord suggestion extras */
  suggestBorrowed: boolean;
  suggestSecondary: boolean;
  suggestPivots: boolean;
  /** shown on lyric cards */
  artistName: string;
  handle: string;
  /** favourite lyric card presets */
  cardFavs: string[];
  /** what the app opens on: the worlds, the last world, or the last song */
  openOn: 'worlds' | 'world' | 'song';
  /** how the song library is shown, and saved views */
  library: LibraryPrefs;
  /** the song screen: the quiet page, or the one with tabs and tools */
  writingPage: 'new' | 'old';
  /** the copy of everything made before the quiet page was first shown */
  safetyCopy: { at: number; songs: number } | null;
  /** songs shown as a clean-slate draft (no sections, one Tools menu) */
  drafts: string[];
  /** which buttons, tools and tabs each screen shows, in order (the rest are under More) */
  modules: ModulesLayout;
  /** what you play: Learn shows only what that player needs; null shows everything */
  plays: BandPartId | null;
  /** the world in use (see db/worlds.ts) */
  world: string;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  custom: {},
  showSyllables: true,
  showStress: false,
  showScheme: true,
  highlight: true,
  soundModes: DEFAULT_SOUND_SETTINGS.modes,
  sensitivity: DEFAULT_SOUND_SETTINGS.sensitivity,
  scope: DEFAULT_SOUND_SETTINGS.scope,
  palette: 'calm',
  clicheFlags: false,
  vocalLow: 52,
  vocalHigh: 72,
  instrument: 'piano',
  piano: PIANO_DEFAULTS,
  preferFlats: false,
  showChords: false,
  romanChords: false,
  volume: 0.7,
  audioMode: 'smooth',
  pattern: 'strum-folk',
  customStrums: [],
  metronome: false,
  arpeggio: false,
  smooth: true,
  chordSheet: false,
  dailyIdea: true,
  ideaHiddenDay: null,
  constraint: null,
  avoidBarres: false,
  sheetSize: 20,
  stageContrast: false,
  stageLayout: 'scroll',
  suggestBorrowed: false,
  suggestSecondary: false,
  suggestPivots: false,
  artistName: '',
  handle: '',
  cardFavs: [],
  openOn: 'worlds',
  library: DEFAULT_LIBRARY,
  // the older browser tests ask for the older screen this way
  writingPage: (globalThis as { STANZA_OLD_PAGE?: boolean }).STANZA_OLD_PAGE ? 'old' : 'new',
  safetyCopy: null,
  drafts: [],
  modules: defaultModules(),
  plays: null,
  world: OPEN_WORLD_ID,
};

interface SettingsStore extends Settings {
  loaded: boolean;
  load: () => Promise<void>;
  set: (patch: Partial<Settings>) => void;
  /** like set, for things changed continuously (sliders): updates now, saves a moment after the last change */
  setLive: (patch: Partial<Settings>) => void;
  /** adjust accent and type */
  setCustom: (patch: Partial<Tweaks>) => void;
  /** clear all tweaks */
  resetCustom: () => void;
}

let liveTimer: ReturnType<typeof setTimeout> | null = null;

function persist() {
  const { loaded: _l, load: _a, set: _b, setLive: _c, setCustom: _d, resetCustom: _f, ...prefs } = useSettings.getState();
  getDb().then((db) => repo.setSetting(db, 'prefs', prefs));
}

export const useSettings = create<SettingsStore>((set, get) => ({
  ...DEFAULT_SETTINGS,
  loaded: false,
  load: async () => {
    const db = await getDb();
    const saved = await repo.getSetting<Partial<Settings>>(db, 'prefs', {});
    const old = saved as { startScreen?: string; skipChooser?: boolean };
    const known = Object.fromEntries(Object.entries(saved).filter(([k]) => k in DEFAULT_SETTINGS)) as Partial<Settings>;
    set({
      ...DEFAULT_SETTINGS,
      ...known,
      stageLayout: saved.stageLayout === 'pages' ? 'pages' : 'scroll',
      custom: cleanTweaks(saved.custom),
      instrument: INSTRUMENTS.some((i) => i.id === saved.instrument) ? saved.instrument! : 'piano',
      piano: cleanPiano(saved.piano),
      openOn: ['worlds', 'world', 'song'].includes(saved.openOn as string) ? saved.openOn! : old.skipChooser ? (old.startScreen === 'write' ? 'song' : 'world') : 'worlds',
      library: normalizeLibraryPrefs(saved.library),
      cardFavs: Array.isArray(saved.cardFavs) ? saved.cardFavs.filter((x) => typeof x === 'string') : [],
      drafts: Array.isArray(saved.drafts) ? saved.drafts.filter((x) => typeof x === 'string').slice(-500) : [],
      modules: normalizeModules(saved.modules),
      plays: PLAYS.find(([x]) => x === saved.plays)?.[0] ?? null,
      world: typeof saved.world === 'string' && saved.world ? saved.world : OPEN_WORLD_ID,
      loaded: true,
    });
  },
  set: (patch) => {
    set(patch);
    persist();
  },
  setLive: (patch) => {
    set(patch);
    if (liveTimer) clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      liveTimer = null;
      persist();
    }, 300);
  },
  setCustom: (patch) => get().setLive({ custom: cleanTweaks({ ...get().custom, ...patch }) }),
  resetCustom: () => get().set({ custom: {} }),
}));

export async function getSettings(): Promise<Settings> {
  const s = useSettings.getState();
  if (!s.loaded) await s.load();
  return useSettings.getState();
}
