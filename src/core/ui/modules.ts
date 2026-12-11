/**
 * Screen modules: every optional button, tool, tab and panel on a screen is a
 * module in a slot. A slot's layout is the list of all its modules in order,
 * each shown or hidden. Hidden modules are never lost: each screen offers them
 * in its "More" panel. The defaults are calm (essentials only); "Show
 * everything" and per-module toggles open the rest. Saved layouts are cleaned
 * on load, so adding a module later only needs an entry here (it arrives
 * hidden for people who already arranged that screen).
 */
export type SlotId = 'song.tools' | 'song.tabs' | 'library.controls' | 'app.nav' | 'music.tabs';

export interface ModuleInfo {
  id: string;
  name: string;
  blurb: string;
  /** shown in the calm default */
  calm?: boolean;
  /** always shown, can't be hidden or moved past (the screen needs it) */
  fixed?: boolean;
}

export interface SlotInfo {
  name: string;
  screen: string;
  modules: ModuleInfo[];
}

export interface ModuleState {
  id: string;
  hidden: boolean;
}
export type SlotLayout = ModuleState[];
export type ModulesLayout = Record<SlotId, SlotLayout>;

export const SLOTS: Record<SlotId, SlotInfo> = {
  'song.tools': {
    name: 'Writing tools',
    screen: 'Song: the strip above your words',
    modules: [
      { id: 'words', name: 'Words', blurb: 'Rhymes, thesaurus and dictionary', calm: true },
      { id: 'highlight', name: 'Highlight', blurb: 'Sound highlighting and rhyme colours', calm: true },
      { id: 'draft', name: 'Draft mode', blurb: 'A clean black page, every tool in one menu' },
      { id: 'sheet', name: 'Chord sheet', blurb: 'Read-only chord sheet view' },
      { id: 'cards', name: 'Rule cards', blurb: 'Write inside a rule' },
      { id: 'import', name: 'Import', blurb: 'Paste lyrics into this song' },
    ],
  },
  'song.tabs': {
    name: 'Song tabs',
    screen: 'Song: the bar at the bottom',
    modules: [
      { id: 'write', name: 'Write', blurb: 'Your words', calm: true, fixed: true },
      { id: 'music', name: 'Music', blurb: 'Chords, play-along, band', calm: true },
      { id: 'takes', name: 'Takes', blurb: 'Recordings of this song', calm: true },
      { id: 'shape', name: 'Shape', blurb: 'Energy, rhyme web, progress' },
      { id: 'song', name: 'Song', blurb: 'Details, versions, share, kit', calm: true },
    ],
  },
  'library.controls': {
    name: 'Song list',
    screen: 'Songs screen',
    modules: [
      { id: 'search', name: 'Search', blurb: 'Search lyrics, titles, transcripts', calm: true, fixed: true },
      { id: 'status', name: 'Status and tags', blurb: 'Filter by idea, draft, finished or a tag', calm: true },
      { id: 'folders', name: 'Folders', blurb: 'Folder filter and new folder' },
      { id: 'views', name: 'View and sort', blurb: 'List, grid, board, shelves; sort; saved views' },
      { id: 'idea', name: 'Idea of the day', blurb: 'A writing prompt (never lyrics)' },
      { id: 'shortcuts', name: 'Inbox, Scrapyard, Setlists', blurb: 'Shortcuts with counts' },
      { id: 'trash', name: 'Trash', blurb: 'Deleted songs' },
      { id: 'import', name: 'Import', blurb: 'Paste lyrics or a project file' },
    ],
  },
  'app.nav': {
    name: 'Main bar',
    screen: 'The bar on Home and Songs',
    modules: [
      { id: 'home', name: 'Home', blurb: 'Your home blocks', calm: true, fixed: true },
      { id: 'songs', name: 'Songs', blurb: 'All your songs', calm: true },
      { id: 'capture', name: 'Capture', blurb: 'Record an idea fast', calm: true },
      { id: 'inbox', name: 'Inbox', blurb: 'Ideas not in a song yet', calm: true },
      { id: 'sets', name: 'Sets', blurb: 'Setlists for shows' },
    ],
  },
  'music.tabs': {
    name: 'Music tabs',
    screen: 'Song → Music',
    modules: [
      { id: 'play', name: 'Play', blurb: 'Play the chords, tempo, band', calm: true, fixed: true },
      { id: 'ideas', name: 'Ideas', blurb: 'Progressions to try', calm: true },
      { id: 'shapes', name: 'Shapes', blurb: 'Guitar chord shapes', calm: true },
      { id: 'practice', name: 'Practice', blurb: 'Loop, slow start, speed ramp' },
      { id: 'circle', name: 'Circle', blurb: 'Circle of fifths' },
      { id: 'detect', name: 'Listen', blurb: 'Hear the chords you play; tuner and drone' },
    ],
  },
};

export const SLOT_IDS = Object.keys(SLOTS) as SlotId[];

const info = (slot: SlotId, id: string) => SLOTS[slot].modules.find((m) => m.id === id);

export function defaultSlot(slot: SlotId): SlotLayout {
  const mods = SLOTS[slot].modules;
  // calm modules first in their listed order, the rest after them, hidden
  return [...mods.filter((m) => m.calm), ...mods.filter((m) => !m.calm)].map((m) => ({ id: m.id, hidden: !m.calm }));
}

export function everythingSlot(slot: SlotId): SlotLayout {
  return SLOTS[slot].modules.map((m) => ({ id: m.id, hidden: false }));
}

export function defaultModules(): ModulesLayout {
  return Object.fromEntries(SLOT_IDS.map((s) => [s, defaultSlot(s)])) as ModulesLayout;
}

export function normalizeSlot(slot: SlotId, raw: unknown): SlotLayout {
  if (!Array.isArray(raw)) return defaultSlot(slot);
  const out: SlotLayout = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const m = typeof o.id === 'string' ? info(slot, o.id) : undefined;
    if (!m || out.some((x) => x.id === m.id)) continue;
    out.push({ id: m.id, hidden: !m.fixed && o.hidden === true });
  }
  if (!out.length) return defaultSlot(slot);
  for (const m of SLOTS[slot].modules) if (!out.some((x) => x.id === m.id)) out.push({ id: m.id, hidden: !m.fixed });
  return out;
}

export function normalizeModules(raw: unknown): ModulesLayout {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(SLOT_IDS.map((s) => [s, normalizeSlot(s, o[s])])) as ModulesLayout;
}

export const shownIn = (l: SlotLayout, _slot?: SlotId) => l.filter((m) => !m.hidden).map((m) => m.id);
export const hiddenIn = (l: SlotLayout, _slot?: SlotId) => l.filter((m) => m.hidden).map((m) => m.id);

export function toggleModule(l: SlotLayout, slot: SlotId, id: string): SlotLayout {
  if (info(slot, id)?.fixed) return l;
  return l.map((m) => (m.id === id ? { ...m, hidden: !m.hidden } : m));
}

export function moveModule(l: SlotLayout, id: string, dir: -1 | 1): SlotLayout {
  const i = l.findIndex((m) => m.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= l.length) return l;
  const out = [...l];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export const moduleName = (slot: SlotId, id: string) => info(slot, id)?.name ?? id;
export const moduleInfo = info;
