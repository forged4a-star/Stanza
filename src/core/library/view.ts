/**
 * How the song library is shown: the view (list, grid, board, shelves),
 * sort and grouping, plus saved views. Pure functions over list items so
 * every view orders songs the same way.
 */
import { SONG_STATUSES, type SongStatus } from '../model';
import { LYRIC_TARGET, songProgress } from '../song/progress';

export type LibView = 'list' | 'grid' | 'board' | 'shelves';
export type LibSort = 'recent' | 'title' | 'newest' | 'progress';
export type LibGroup = 'none' | 'status' | 'folder';
export const LIB_VIEWS: LibView[] = ['list', 'grid', 'board', 'shelves'];
export const LIB_SORTS: LibSort[] = ['recent', 'title', 'newest', 'progress'];
export const LIB_GROUPS: LibGroup[] = ['none', 'status', 'folder'];

export interface SavedView {
  id: string;
  name: string;
  query: string;
  status: SongStatus | null;
  tag: string | null;
  folder: string | null | 'all';
  view: LibView;
  sort: LibSort;
  group: LibGroup;
}

export interface LibraryPrefs {
  view: LibView;
  sort: LibSort;
  group: LibGroup;
  saved: SavedView[];
}

export const DEFAULT_LIBRARY: LibraryPrefs = { view: 'list', sort: 'recent', group: 'none', saved: [] };
export const MAX_SAVED = 20;

/** the parts of a song list item the views use */
export interface ListItemLike {
  id: string;
  title: string;
  status: SongStatus;
  folderId: string | null;
  updatedAt: number;
  createdAt: number;
  pinned: boolean;
  progress: { lines: number; chordSections: number; melodySections: number; takes: number };
}

const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);

export function normalizeLibraryPrefs(raw: unknown): LibraryPrefs {
  if (!raw || typeof raw !== 'object') return DEFAULT_LIBRARY;
  const o = raw as Record<string, unknown>;
  const saved: SavedView[] = [];
  if (Array.isArray(o.saved))
    for (const s of o.saved) {
      if (!s || typeof s !== 'object') continue;
      const v = s as Record<string, unknown>;
      if (typeof v.name !== 'string' || !v.name.trim()) continue;
      saved.push({
        id: str(v.id, `v${saved.length}`),
        name: v.name.slice(0, 40),
        query: str(v.query),
        status: pick<SongStatus | 'none'>(v.status, [...SONG_STATUSES, 'none'], 'none') === 'none' ? null : (v.status as SongStatus),
        tag: typeof v.tag === 'string' ? v.tag : null,
        folder: v.folder === null ? null : typeof v.folder === 'string' ? v.folder : 'all',
        view: pick(v.view, LIB_VIEWS, 'list'),
        sort: pick(v.sort, LIB_SORTS, 'recent'),
        group: pick(v.group, LIB_GROUPS, 'none'),
      });
      if (saved.length >= MAX_SAVED) break;
    }
  return { view: pick(o.view, LIB_VIEWS, 'list'), sort: pick(o.sort, LIB_SORTS, 'recent'), group: pick(o.group, LIB_GROUPS, 'none'), saved };
}

/** 0..1, how finished a song is (the same measure as its progress ring) */
export function progressScore(p: ListItemLike['progress'], title = ''): number {
  // the ring's fraction, with lines written so far breaking ties between songs at the same step
  return songProgress({ title, lines: p.lines, chordSections: p.chordSections, melodySections: p.melodySections, takes: p.takes }).fraction + (Math.min(p.lines, LYRIC_TARGET) / LYRIC_TARGET) * 0.01;
}

const byRecent = (a: ListItemLike, b: ListItemLike) => b.updatedAt - a.updatedAt;

export function sortSongs<T extends ListItemLike>(items: T[], sort: LibSort): T[] {
  const out = [...items];
  if (sort === 'recent') out.sort((a, b) => Number(b.pinned) - Number(a.pinned) || byRecent(a, b));
  if (sort === 'newest') out.sort((a, b) => b.createdAt - a.createdAt || byRecent(a, b));
  if (sort === 'title')
    out.sort((a, b) => {
      const x = a.title.trim();
      const y = b.title.trim();
      if (!x !== !y) return x ? -1 : 1;
      return x.localeCompare(y, undefined, { sensitivity: 'base' }) || byRecent(a, b);
    });
  if (sort === 'progress') out.sort((a, b) => progressScore(b.progress, b.title) - progressScore(a.progress, a.title) || byRecent(a, b));
  return out;
}

const STATUS_TITLES: Record<SongStatus, string> = { idea: 'Ideas', draft: 'Drafts', finished: 'Finished' };

export function groupSongs<T extends ListItemLike>(items: T[], by: LibGroup, folders: { id: string; name: string }[]): { key: string; title: string; items: T[] }[] {
  if (by === 'none') return [{ key: 'all', title: '', items }];
  if (by === 'status')
    return SONG_STATUSES.map((s) => ({ key: s, title: STATUS_TITLES[s], items: items.filter((i) => i.status === s) })).filter((g) => g.items.length);
  const groups = folders.map((f) => ({ key: f.id, title: f.name, items: items.filter((i) => i.folderId === f.id) }));
  groups.push({ key: 'none', title: 'No folder', items: items.filter((i) => !i.folderId || !folders.some((f) => f.id === i.folderId)) });
  return groups.filter((g) => g.items.length);
}

export function boardColumns<T extends ListItemLike>(items: T[]): { status: SongStatus; title: string; items: T[] }[] {
  return SONG_STATUSES.map((s) => ({ status: s, title: STATUS_TITLES[s], items: items.filter((i) => i.status === s) }));
}

export function nextStatus(s: SongStatus): SongStatus {
  return SONG_STATUSES[(SONG_STATUSES.indexOf(s) + 1) % SONG_STATUSES.length];
}
