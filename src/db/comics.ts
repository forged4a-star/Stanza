/**
 * Comics and manga: a comic holds pages, a page holds numbered panels, a panel
 * holds ordered lines (dialogue, caption, SFX, thought). Pages and panels can
 * carry art: the stored file name of an image picked from the phone.
 *
 * Deletes are soft (deleted_at) so they can be undone and travel in the sync
 * file. Order is a plain number renumbered 0..n whenever it changes.
 */
import { parseBackground } from '../core/worlds/background';
import { newId } from '../core/util/id';
import type { SqlDriver } from './driver';

type Row = Record<string, any>;

export type LineKind = 'dialogue' | 'caption' | 'sfx' | 'thought';
export const LINE_KINDS: LineKind[] = ['dialogue', 'caption', 'sfx', 'thought'];

export interface Comic {
  id: string;
  worldId: string;
  title: string;
  /** right-to-left reading order */
  manga: boolean;
  notes: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}
export interface ComicSummary extends Comic {
  pages: number;
  panels: number;
}
export interface ComicLine {
  id: string;
  panelId: string;
  kind: LineKind;
  characterId: string | null;
  text: string;
}
export interface ComicPanel {
  id: string;
  pageId: string;
  description: string;
  shot: string;
  size: string;
  art: string | null;
  lines: ComicLine[];
}
export interface ComicPage {
  id: string;
  comicId: string;
  notes: string;
  art: string | null;
  panels: ComicPanel[];
}
export interface ComicFull {
  comic: Comic;
  pages: ComicPage[];
}

const comicFrom = (r: Row): Comic => ({ id: r.id, worldId: r.world_id, title: r.title, manga: !!r.manga, notes: r.notes, createdAt: r.created_at, updatedAt: r.updated_at, deletedAt: r.deleted_at ?? null });
const lineFrom = (r: Row): ComicLine => ({ id: r.id, panelId: r.panel_id, kind: (LINE_KINDS as string[]).includes(r.kind) ? r.kind : 'dialogue', characterId: r.character_id ?? null, text: r.text });

/** a clock that never repeats, so "newer wins" always sees the latest change as newer */
let last = 0;
const now = () => (last = Math.max(Date.now(), last + 1));

const PARENT: Record<string, string> = { comic_pages: 'comic_id', comic_panels: 'page_id', comic_lines: 'panel_id' };

async function siblings(d: SqlDriver, table: string, parentId: string): Promise<string[]> {
  const rows = await d.all<Row>(`SELECT id FROM ${table} WHERE ${PARENT[table]} = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [parentId]);
  return rows.map((r) => r.id);
}

async function renumber(d: SqlDriver, table: string, ids: string[]): Promise<void> {
  const at = now();
  for (let i = 0; i < ids.length; i++) await d.run(`UPDATE ${table} SET sort = ?, updated_at = ? WHERE id = ?`, [i, at, ids[i]]);
}

/** put `id` right after `after` (or at the end) among its siblings */
async function place(d: SqlDriver, table: string, parentId: string, id: string, after?: string | null): Promise<void> {
  const ids = (await siblings(d, table, parentId)).filter((x) => x !== id);
  const at = after ? ids.indexOf(after) + 1 : ids.length;
  ids.splice(at <= 0 && after ? ids.length : at, 0, id);
  await renumber(d, table, ids);
}

async function move(d: SqlDriver, table: string, id: string, dir: -1 | 1): Promise<void> {
  const r = await d.first<Row>(`SELECT ${PARENT[table]} AS p FROM ${table} WHERE id = ?`, [id]);
  if (!r) return;
  const ids = await siblings(d, table, r.p);
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await renumber(d, table, ids);
  await touchFrom(d, table, id);
}

/** mark the comic that owns a row as changed */
async function touchFrom(d: SqlDriver, table: string, id: string): Promise<void> {
  let comicId: string | null = null;
  if (table === 'comics') comicId = id;
  else if (table === 'comic_pages') comicId = (await d.first<Row>(`SELECT comic_id FROM comic_pages WHERE id = ?`, [id]))?.comic_id ?? null;
  else if (table === 'comic_panels') comicId = (await d.first<Row>(`SELECT pg.comic_id FROM comic_panels p JOIN comic_pages pg ON pg.id = p.page_id WHERE p.id = ?`, [id]))?.comic_id ?? null;
  else if (table === 'comic_lines')
    comicId = (await d.first<Row>(`SELECT pg.comic_id FROM comic_lines l JOIN comic_panels p ON p.id = l.panel_id JOIN comic_pages pg ON pg.id = p.page_id WHERE l.id = ?`, [id]))?.comic_id ?? null;
  if (comicId) await d.run(`UPDATE comics SET updated_at = ? WHERE id = ?`, [now(), comicId]);
}

// ---- comics

export async function listComics(d: SqlDriver, world?: string): Promise<ComicSummary[]> {
  const rows = await d.all<Row>(
    `SELECT c.*,
       (SELECT COUNT(*) FROM comic_pages pg WHERE pg.comic_id = c.id AND pg.deleted_at IS NULL) AS n_pages,
       (SELECT COUNT(*) FROM comic_panels p JOIN comic_pages pg ON pg.id = p.page_id WHERE pg.comic_id = c.id AND pg.deleted_at IS NULL AND p.deleted_at IS NULL) AS n_panels
     FROM comics c WHERE c.deleted_at IS NULL ${world ? 'AND c.world_id = ?' : ''} ORDER BY c.updated_at DESC, c.rowid DESC`,
    world ? [world] : []
  );
  return rows.map((r) => ({ ...comicFrom(r), pages: r.n_pages, panels: r.n_panels }));
}

export async function getComic(d: SqlDriver, id: string): Promise<Comic | null> {
  const r = await d.first<Row>(`SELECT * FROM comics WHERE id = ?`, [id]);
  return r ? comicFrom(r) : null;
}

export async function createComic(d: SqlDriver, opts: { world: string; title: string; manga?: boolean }): Promise<Comic> {
  const at = now();
  const comic: Comic = { id: newId(), worldId: opts.world, title: opts.title.trim() || 'Untitled comic', manga: !!opts.manga, notes: '', createdAt: at, updatedAt: at, deletedAt: null };
  await d.run(`INSERT INTO comics (id, world_id, title, manga, notes, created_at, updated_at) VALUES (?, ?, ?, ?, '', ?, ?)`, [comic.id, comic.worldId, comic.title, comic.manga ? 1 : 0, at, at]);
  await addPage(d, comic.id);
  return comic;
}

export async function updateComic(d: SqlDriver, id: string, patch: Partial<Pick<Comic, 'title' | 'manga' | 'notes' | 'worldId'>>): Promise<void> {
  const cur = await getComic(d, id);
  if (!cur) return;
  const title = patch.title !== undefined && patch.title.trim() ? patch.title.trim() : cur.title;
  await d.run(`UPDATE comics SET title = ?, manga = ?, notes = ?, world_id = ?, updated_at = ? WHERE id = ?`, [title, (patch.manga ?? cur.manga) ? 1 : 0, patch.notes ?? cur.notes, patch.worldId ?? cur.worldId, now(), id]);
}

export const deleteComic = (d: SqlDriver, id: string) => d.run(`UPDATE comics SET deleted_at = ?, updated_at = ? WHERE id = ?`, [now(), now(), id]);
export const restoreComic = (d: SqlDriver, id: string) => d.run(`UPDATE comics SET deleted_at = NULL, updated_at = ? WHERE id = ?`, [now(), id]);

export async function loadComic(d: SqlDriver, id: string): Promise<ComicFull | null> {
  const comic = await getComic(d, id);
  if (!comic) return null;
  const pages = await d.all<Row>(`SELECT * FROM comic_pages WHERE comic_id = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [id]);
  const panels = await d.all<Row>(
    `SELECT p.* FROM comic_panels p JOIN comic_pages pg ON pg.id = p.page_id WHERE pg.comic_id = ? AND p.deleted_at IS NULL ORDER BY p.sort, p.created_at, p.rowid`,
    [id]
  );
  const lines = await d.all<Row>(
    `SELECT l.* FROM comic_lines l JOIN comic_panels p ON p.id = l.panel_id JOIN comic_pages pg ON pg.id = p.page_id WHERE pg.comic_id = ? AND l.deleted_at IS NULL ORDER BY l.sort, l.created_at, l.rowid`,
    [id]
  );
  const byPanel = new Map<string, ComicLine[]>();
  for (const l of lines) (byPanel.get(l.panel_id) ?? byPanel.set(l.panel_id, []).get(l.panel_id)!).push(lineFrom(l));
  const byPage = new Map<string, ComicPanel[]>();
  for (const p of panels)
    (byPage.get(p.page_id) ?? byPage.set(p.page_id, []).get(p.page_id)!).push({ id: p.id, pageId: p.page_id, description: p.description, shot: p.shot, size: p.size, art: p.art ?? null, lines: byPanel.get(p.id) ?? [] });
  return { comic, pages: pages.map((p) => ({ id: p.id, comicId: p.comic_id, notes: p.notes, art: p.art ?? null, panels: byPage.get(p.id) ?? [] })) };
}

// ---- pages

/** A new page with one empty panel, after `afterPageId` (or at the end). */
export async function addPage(d: SqlDriver, comicId: string, afterPageId?: string | null): Promise<{ id: string }> {
  const id = newId();
  const at = now();
  await d.run(`INSERT INTO comic_pages (id, comic_id, sort, notes, created_at, updated_at) VALUES (?, ?, 1e9, '', ?, ?)`, [id, comicId, at, at]);
  await place(d, 'comic_pages', comicId, id, afterPageId);
  await addPanel(d, id);
  return { id };
}

export async function updatePage(d: SqlDriver, id: string, patch: { notes?: string; art?: string | null }): Promise<void> {
  const sets: string[] = [];
  const params: (string | number | null)[] = [];
  if (patch.notes !== undefined) (sets.push('notes = ?'), params.push(patch.notes));
  if (patch.art !== undefined) (sets.push('art = ?'), params.push(patch.art));
  if (!sets.length) return;
  await d.run(`UPDATE comic_pages SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`, [...params, now(), id]);
  await touchFrom(d, 'comic_pages', id);
}

export async function deletePage(d: SqlDriver, id: string): Promise<void> {
  await d.run(`UPDATE comic_pages SET deleted_at = ?, updated_at = ? WHERE id = ?`, [now(), now(), id]);
  await touchFrom(d, 'comic_pages', id);
}
export async function restorePage(d: SqlDriver, id: string): Promise<void> {
  await d.run(`UPDATE comic_pages SET deleted_at = NULL, updated_at = ? WHERE id = ?`, [now(), id]);
  await touchFrom(d, 'comic_pages', id);
}
export const movePage = (d: SqlDriver, id: string, dir: -1 | 1) => move(d, 'comic_pages', id, dir);

/** A copy of the page and its panels and lines, right after it. */
export async function duplicatePage(d: SqlDriver, id: string): Promise<{ id: string }> {
  const pg = await d.first<Row>(`SELECT * FROM comic_pages WHERE id = ?`, [id]);
  if (!pg) throw new Error('No such page');
  const copy = newId();
  const at = now();
  await d.run(`INSERT INTO comic_pages (id, comic_id, sort, notes, art, created_at, updated_at) VALUES (?, ?, 1e9, ?, ?, ?, ?)`, [copy, pg.comic_id, pg.notes, pg.art, at, at]);
  for (const p of await d.all<Row>(`SELECT id FROM comic_panels WHERE page_id = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [id])) await copyPanel(d, p.id, copy);
  await place(d, 'comic_pages', pg.comic_id, copy, id);
  await touchFrom(d, 'comic_pages', copy);
  return { id: copy };
}

/** `panelId` and every panel after it move to a new page right after this one. */
export async function splitPage(d: SqlDriver, pageId: string, panelId: string): Promise<{ id: string } | null> {
  const ids = await siblings(d, 'comic_panels', pageId);
  const i = ids.indexOf(panelId);
  if (i <= 0) return null;
  const pg = await d.first<Row>(`SELECT comic_id FROM comic_pages WHERE id = ?`, [pageId]);
  const id = newId();
  const at = now();
  await d.run(`INSERT INTO comic_pages (id, comic_id, sort, notes, created_at, updated_at) VALUES (?, ?, 1e9, '', ?, ?)`, [id, pg!.comic_id, at, at]);
  await place(d, 'comic_pages', pg!.comic_id, id, pageId);
  for (const p of ids.slice(i)) await d.run(`UPDATE comic_panels SET page_id = ?, updated_at = ? WHERE id = ?`, [id, now(), p]);
  await renumber(d, 'comic_panels', ids.slice(i));
  await touchFrom(d, 'comic_pages', id);
  return { id };
}

// ---- panels

export async function addPanel(d: SqlDriver, pageId: string, afterPanelId?: string | null): Promise<{ id: string }> {
  const id = newId();
  const at = now();
  await d.run(`INSERT INTO comic_panels (id, page_id, sort, created_at, updated_at) VALUES (?, ?, 1e9, ?, ?)`, [id, pageId, at, at]);
  await place(d, 'comic_panels', pageId, id, afterPanelId);
  await touchFrom(d, 'comic_panels', id);
  return { id };
}

export async function updatePanel(d: SqlDriver, id: string, patch: Partial<{ description: string; shot: string; size: string; art: string | null }>): Promise<void> {
  const keys = (['description', 'shot', 'size', 'art'] as const).filter((k) => patch[k] !== undefined);
  if (!keys.length) return;
  await d.run(`UPDATE comic_panels SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, [...keys.map((k) => patch[k] as string | null), now(), id]);
  await touchFrom(d, 'comic_panels', id);
}

export async function deletePanel(d: SqlDriver, id: string): Promise<void> {
  await d.run(`UPDATE comic_panels SET deleted_at = ?, updated_at = ? WHERE id = ?`, [now(), now(), id]);
  await touchFrom(d, 'comic_panels', id);
}
export async function restorePanel(d: SqlDriver, id: string): Promise<void> {
  await d.run(`UPDATE comic_panels SET deleted_at = NULL, updated_at = ? WHERE id = ?`, [now(), id]);
  await touchFrom(d, 'comic_panels', id);
}
export const movePanel = (d: SqlDriver, id: string, dir: -1 | 1) => move(d, 'comic_panels', id, dir);

async function copyPanel(d: SqlDriver, panelId: string, toPage: string): Promise<string> {
  const p = await d.first<Row>(`SELECT * FROM comic_panels WHERE id = ?`, [panelId]);
  const id = newId();
  const at = now();
  await d.run(`INSERT INTO comic_panels (id, page_id, sort, description, shot, size, art, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, toPage, p!.sort, p!.description, p!.shot, p!.size, p!.art, at, at]);
  for (const l of await d.all<Row>(`SELECT * FROM comic_lines WHERE panel_id = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [panelId]))
    await d.run(`INSERT INTO comic_lines (id, panel_id, sort, kind, character_id, text, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [newId(), id, l.sort, l.kind, l.character_id, l.text, at, at]);
  return id;
}

/** A copy of the panel and its lines, right after it. */
export async function duplicatePanel(d: SqlDriver, id: string): Promise<{ id: string }> {
  const p = await d.first<Row>(`SELECT page_id FROM comic_panels WHERE id = ?`, [id]);
  if (!p) throw new Error('No such panel');
  const copy = await copyPanel(d, id, p.page_id);
  await place(d, 'comic_panels', p.page_id, copy, id);
  await touchFrom(d, 'comic_panels', copy);
  return { id: copy };
}

// ---- lines

export async function addLine(d: SqlDriver, panelId: string, kind: LineKind, characterId: string | null = null): Promise<ComicLine> {
  const id = newId();
  const at = now();
  await d.run(`INSERT INTO comic_lines (id, panel_id, sort, kind, character_id, text, created_at, updated_at) VALUES (?, ?, 1e9, ?, ?, '', ?, ?)`, [id, panelId, kind, characterId, at, at]);
  await place(d, 'comic_lines', panelId, id);
  await touchFrom(d, 'comic_lines', id);
  return { id, panelId, kind, characterId, text: '' };
}

export async function updateLine(d: SqlDriver, id: string, patch: Partial<{ kind: LineKind; characterId: string | null; text: string }>): Promise<void> {
  const cols: [string, string | null][] = [];
  if (patch.kind !== undefined) cols.push(['kind', patch.kind]);
  if (patch.characterId !== undefined) cols.push(['character_id', patch.characterId]);
  if (patch.text !== undefined) cols.push(['text', patch.text]);
  if (!cols.length) return;
  await d.run(`UPDATE comic_lines SET ${cols.map(([k]) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, [...cols.map(([, v]) => v), now(), id]);
  await touchFrom(d, 'comic_lines', id);
}

export async function deleteLine(d: SqlDriver, id: string): Promise<void> {
  await d.run(`UPDATE comic_lines SET deleted_at = ?, updated_at = ? WHERE id = ?`, [now(), now(), id]);
  await touchFrom(d, 'comic_lines', id);
}
export async function restoreLine(d: SqlDriver, id: string): Promise<void> {
  await d.run(`UPDATE comic_lines SET deleted_at = NULL, updated_at = ? WHERE id = ?`, [now(), id]);
  await touchFrom(d, 'comic_lines', id);
}
export const moveLine = (d: SqlDriver, id: string, dir: -1 | 1) => move(d, 'comic_lines', id, dir);

/** every art file a page or panel uses (for the sync file) */
export async function artFiles(d: SqlDriver): Promise<string[]> {
  const rows = await d.all<Row>(`SELECT art FROM comic_pages WHERE art IS NOT NULL UNION SELECT art FROM comic_panels WHERE art IS NOT NULL`);
  // photos used as a world's background travel with the art
  const photos = (await d.all<Row>(`SELECT background FROM worlds WHERE background LIKE '%"photo"%'`)).map((r) => parseBackground(r.background, '')).flatMap((b) => (b.kind === 'photo' ? [b.photo] : []));
  return [...new Set([...rows.map((r) => r.art as string), ...photos])];
}
