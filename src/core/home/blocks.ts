/**
 * Home is a stack of blocks the writer arranges. A layout is just the list
 * of every block kind in order, each shown or hidden, small or large. Saved
 * layouts are cleaned on load, so a new block kind in a later version only
 * needs an entry here.
 */
export type BlockKind = 'continue' | 'quick' | 'recent' | 'pinned' | 'status' | 'idea' | 'inbox' | 'sets' | 'stats' | 'goals' | 'made';
export type BlockSize = 'small' | 'large';

export interface Block {
  kind: BlockKind;
  size: BlockSize;
  hidden: boolean;
}
export type HomeLayout = Block[];

export const BLOCK_INFO: Record<BlockKind, { name: string; blurb: string; sizes: boolean }> = {
  continue: { name: 'Continue writing', blurb: 'The song you were last on', sizes: true },
  quick: { name: 'Quick actions', blurb: 'New song, record, import, search', sizes: false },
  recent: { name: 'Recent songs', blurb: 'What you touched lately', sizes: true },
  pinned: { name: 'Pinned', blurb: 'Songs you pinned', sizes: true },
  status: { name: 'Where things stand', blurb: 'Ideas, drafts and finished songs', sizes: false },
  idea: { name: 'Idea of the day', blurb: 'A writing prompt (never lyrics)', sizes: false },
  inbox: { name: 'Inbox', blurb: 'Ideas and takes not in a song yet', sizes: true },
  sets: { name: 'Setlists', blurb: 'Your sets for shows', sizes: false },
  stats: { name: 'Writing streak', blurb: 'Days written and words this week', sizes: false },
  goals: { name: 'Goals', blurb: 'Songs with a goal and how close they are', sizes: false },
  made: { name: 'Made', blurb: 'Lyric videos and cards you made', sizes: false },
};

export const BLOCK_KINDS = Object.keys(BLOCK_INFO) as BlockKind[];

/** a layout showing these kinds in this order (sizes per kind), the rest hidden after them */
function layout(shown: (BlockKind | [BlockKind, BlockSize])[]): HomeLayout {
  const out: HomeLayout = shown.map((s) => (Array.isArray(s) ? { kind: s[0], size: s[1], hidden: false } : { kind: s, size: 'small', hidden: false }));
  for (const k of BLOCK_KINDS) if (!out.some((b) => b.kind === k)) out.push({ kind: k, size: 'small', hidden: true });
  return out;
}

export const HOME_PRESETS: { id: string; name: string; blurb: string; layout: HomeLayout }[] = [
  { id: 'calm', name: 'Calm', blurb: 'The song you are on, a few quick actions, recent songs', layout: layout([['continue', 'large'], 'quick', 'recent']) },
  { id: 'writer', name: 'Writer', blurb: 'Get back to the words fast', layout: layout([['continue', 'large'], 'quick', 'recent', 'idea', 'stats', 'status']) },
  { id: 'performer', name: 'Performer', blurb: 'Sets and the songs you play', layout: layout(['continue', 'sets', ['pinned', 'large'], 'recent', 'quick']) },
  { id: 'producer', name: 'Producer', blurb: 'Takes, videos and cards', layout: layout(['continue', 'made', ['inbox', 'large'], 'recent', 'status', 'quick']) },
  { id: 'minimal', name: 'Minimal', blurb: 'Just the essentials', layout: layout([['continue', 'large'], ['recent', 'large']]) },
];

export const DEFAULT_HOME: HomeLayout = HOME_PRESETS[0].layout;


export function presetLayout(id: string): HomeLayout {
  return (HOME_PRESETS.find((p) => p.id === id) ?? HOME_PRESETS[0]).layout;
}

export function normalizeHome(raw: unknown): HomeLayout {
  if (!Array.isArray(raw)) return DEFAULT_HOME;
  const out: HomeLayout = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const kind = o.kind as BlockKind;
    if (!BLOCK_KINDS.includes(kind) || out.some((b) => b.kind === kind)) continue;
    out.push({ kind, size: o.size === 'large' ? 'large' : 'small', hidden: o.hidden === true });
  }
  if (!out.length) return DEFAULT_HOME;
  for (const k of BLOCK_KINDS) if (!out.some((b) => b.kind === k)) out.push({ kind: k, size: 'small', hidden: true });
  return out;
}

/** move a block past the next shown block in that direction */
export function moveBlock(l: HomeLayout, kind: BlockKind, dir: -1 | 1): HomeLayout {
  const i = l.findIndex((b) => b.kind === kind);
  if (i < 0) return l;
  let j = i + dir;
  while (j >= 0 && j < l.length && l[j].hidden && !l[i].hidden) j += dir;
  if (j < 0 || j >= l.length) return l;
  const out = l.filter((_, k) => k !== i);
  out.splice(dir < 0 ? j : j, 0, l[i]);
  return out;
}

export function toggleBlock(l: HomeLayout, kind: BlockKind): HomeLayout {
  return l.map((b) => (b.kind === kind ? { ...b, hidden: !b.hidden } : b));
}

export function sizeBlock(l: HomeLayout, kind: BlockKind): HomeLayout {
  if (!BLOCK_INFO[kind].sizes) return l;
  return l.map((b) => (b.kind === kind ? { ...b, size: b.size === 'large' ? 'small' : 'large' } : b));
}
