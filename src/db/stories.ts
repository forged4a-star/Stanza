/**
 * Stories: a manuscript tree of folders and sections (each section keeps both
 * prose and an outline), saved versions of a section, and a plot map of acts
 * holding beats with a kind and a tension value. Links join any two things in
 * a world (a beat and a section, a song, a comic page...).
 *
 * The app never writes story text: everything here stores what the writer
 * typed and counts it. Deletes are soft (deleted_at) for undo and sync.
 */
import { newId } from '../core/util/id';
import { wordCount } from '../core/comics/script';
import { KIND_TENSION, templateById, BEAT_KINDS, type BeatKind } from '../core/stories/templates';
import type { ImportPlan } from '../core/stories/importText';
import type { Db, SqlDriver, SqlParam } from './driver';

type Row = Record<string, any>;

export type NodeKind = 'folder' | 'section';
export type SectionMode = 'prose' | 'outline';
export interface OutlineItem {
  text: string;
  depth: number;
}
export interface Story {
  id: string;
  worldId: string;
  title: string;
  goalWords: number;
  notes: string;
  createdAt: number;
  updatedAt: number;
}
export interface StorySummary extends Story {
  sections: number;
  words: number;
}
export interface StoryNode {
  id: string;
  storyId: string;
  parentId: string | null;
  kind: NodeKind;
  /** a free label like chapter, scene, interlude */
  role: string;
  title: string;
  mode: SectionMode;
  prose: string;
  outline: OutlineItem[];
  words: number;
  children: StoryNode[];
}
export interface StoryVersion {
  id: string;
  nodeId: string;
  label: string;
  prose: string;
  outline: OutlineItem[];
  at: number;
}
export interface Beat {
  id: string;
  actId: string;
  title: string;
  kind: BeatKind;
  tension: number;
  notes: string;
}
export interface Act {
  id: string;
  storyId: string;
  title: string;
  beats: Beat[];
}
export type LinkType = 'story' | 'section' | 'beat' | 'song' | 'comic' | 'comic_page' | 'character' | 'place';
export interface Ref {
  type: LinkType;
  id: string;
}

let last = 0;
const now = () => (last = Math.max(Date.now(), last + 1));

const parseOutline = (s: string): OutlineItem[] => {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.filter((x) => x && typeof x.text === 'string').map((x) => ({ text: x.text, depth: Math.max(0, Math.min(4, Number(x.depth) || 0)) })) : [];
  } catch {
    return [];
  }
};
const storyFrom = (r: Row): Story => ({ id: r.id, worldId: r.world_id, title: r.title, goalWords: r.goal_words ?? 0, notes: r.notes ?? '', createdAt: r.created_at, updatedAt: r.updated_at });
const nodeFrom = (r: Row): StoryNode => ({
  id: r.id,
  storyId: r.story_id,
  parentId: r.parent_id ?? null,
  kind: r.kind === 'folder' ? 'folder' : 'section',
  role: r.role ?? '',
  title: r.title,
  mode: r.mode === 'outline' ? 'outline' : 'prose',
  prose: r.prose ?? '',
  outline: parseOutline(r.outline ?? '[]'),
  words: r.words ?? 0,
  children: [],
});
const beatFrom = (r: Row): Beat => ({ id: r.id, actId: r.act_id, title: r.title, kind: (BEAT_KINDS as string[]).includes(r.kind) ? r.kind : 'custom', tension: r.tension, notes: r.notes ?? '' });
const clampTension = (n: number) => Math.max(0, Math.min(10, Math.round(Number.isFinite(n) ? n : 5)));

const touch = (d: SqlDriver, storyId: string) => d.run(`UPDATE stories SET updated_at = ? WHERE id = ?`, [now(), storyId]);

// ---- stories

export async function listStories(d: SqlDriver, world?: string): Promise<StorySummary[]> {
  const rows = await d.all<Row>(
    `SELECT s.*,
       (SELECT COUNT(*) FROM story_nodes n WHERE n.story_id = s.id AND n.kind = 'section' AND n.deleted_at IS NULL) AS sections,
       (SELECT COALESCE(SUM(n.words), 0) FROM story_nodes n WHERE n.story_id = s.id AND n.kind = 'section' AND n.deleted_at IS NULL) AS words
     FROM stories s WHERE s.deleted_at IS NULL ${world ? 'AND s.world_id = ?' : ''} ORDER BY s.updated_at DESC`,
    world ? [world] : [],
  );
  return rows.map((r) => ({ ...storyFrom(r), sections: r.sections, words: r.words }));
}

export async function getStory(d: SqlDriver, id: string): Promise<Story | null> {
  const r = await d.first<Row>(`SELECT * FROM stories WHERE id = ? AND deleted_at IS NULL`, [id]);
  return r ? storyFrom(r) : null;
}

export async function createStory(d: SqlDriver, opts: { world: string; title: string }): Promise<Story> {
  const id = newId();
  const at = now();
  await d.run(`INSERT INTO stories (id, world_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`, [id, opts.world, opts.title.trim() || 'Untitled story', at, at]);
  return (await getStory(d, id))!;
}

export async function updateStory(d: SqlDriver, id: string, patch: Partial<{ title: string; goalWords: number; notes: string; worldId: string }>): Promise<void> {
  const sets: string[] = [];
  const args: SqlParam[] = [];
  if (patch.title !== undefined) (sets.push('title = ?'), args.push(patch.title.trim() || 'Untitled story'));
  if (patch.goalWords !== undefined) (sets.push('goal_words = ?'), args.push(Math.max(0, Math.round(patch.goalWords) || 0)));
  if (patch.notes !== undefined) (sets.push('notes = ?'), args.push(patch.notes));
  if (patch.worldId !== undefined) (sets.push('world_id = ?'), args.push(patch.worldId));
  if (!sets.length) return;
  await d.run(`UPDATE stories SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`, [...args, now(), id]);
}

export const deleteStory = (d: SqlDriver, id: string) => d.run(`UPDATE stories SET deleted_at = ?, updated_at = ? WHERE id = ?`, [now(), now(), id]);
export const restoreStory = (d: SqlDriver, id: string) => d.run(`UPDATE stories SET deleted_at = NULL, updated_at = ? WHERE id = ?`, [now(), id]);

// ---- manuscript tree

async function siblingIds(d: SqlDriver, storyId: string, parentId: string | null): Promise<string[]> {
  const rows = await d.all<Row>(`SELECT id FROM story_nodes WHERE story_id = ? AND parent_id IS ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [storyId, parentId]);
  return rows.map((r) => r.id);
}

async function renumber(d: SqlDriver, table: string, ids: string[]): Promise<void> {
  const at = now();
  for (let i = 0; i < ids.length; i++) await d.run(`UPDATE ${table} SET sort = ?, updated_at = ? WHERE id = ?`, [i, at, ids[i]]);
}

export async function getNode(d: SqlDriver, id: string): Promise<StoryNode | null> {
  const r = await d.first<Row>(`SELECT * FROM story_nodes WHERE id = ? AND deleted_at IS NULL`, [id]);
  return r ? nodeFrom(r) : null;
}

/** every live node of a story, as a tree in reading order */
export async function loadTree(d: SqlDriver, storyId: string): Promise<StoryNode[]> {
  const rows = await d.all<Row>(`SELECT * FROM story_nodes WHERE story_id = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [storyId]);
  const nodes = rows.map(nodeFrom);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const roots: StoryNode[] = [];
  for (const n of nodes) {
    const p = n.parentId ? byId.get(n.parentId) : undefined;
    if (p && p.kind === 'folder') p.children.push(n);
    else roots.push(n);
  }
  return roots;
}

/** the tree flattened in reading order, with each node's depth */
export function flatten(tree: StoryNode[], depth = 0, out: { node: StoryNode; depth: number }[] = []) {
  for (const n of tree) {
    out.push({ node: n, depth });
    flatten(n.children, depth + 1, out);
  }
  return out;
}

export async function addNode(
  d: SqlDriver,
  storyId: string,
  opts: { kind: NodeKind; title: string; parentId?: string | null; role?: string; after?: string | null },
): Promise<StoryNode> {
  const id = newId();
  const at = now();
  const parentId = opts.parentId ?? null;
  await d.run(`INSERT INTO story_nodes (id, story_id, parent_id, kind, role, title, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
    id,
    storyId,
    parentId,
    opts.kind,
    opts.role ?? '',
    opts.title.trim() || (opts.kind === 'folder' ? 'New folder' : 'New section'),
    1e9,
    at,
    at,
  ]);
  const ids = (await siblingIds(d, storyId, parentId)).filter((x) => x !== id);
  const i = opts.after ? ids.indexOf(opts.after) + 1 : ids.length;
  ids.splice(i <= 0 ? ids.length : i, 0, id);
  await renumber(d, 'story_nodes', ids);
  await touch(d, storyId);
  return (await getNode(d, id))!;
}

export async function updateNode(
  d: SqlDriver,
  id: string,
  patch: Partial<{ title: string; role: string; prose: string; mode: SectionMode; outline: OutlineItem[] }>,
): Promise<void> {
  const r = await d.first<Row>(`SELECT story_id FROM story_nodes WHERE id = ?`, [id]);
  if (!r) return;
  const sets: string[] = [];
  const args: SqlParam[] = [];
  if (patch.title !== undefined) (sets.push('title = ?'), args.push(patch.title.trim() || 'Untitled'));
  if (patch.role !== undefined) (sets.push('role = ?'), args.push(patch.role.trim()));
  if (patch.prose !== undefined) (sets.push('prose = ?', 'words = ?'), args.push(patch.prose, wordCount(patch.prose)));
  if (patch.mode !== undefined) (sets.push('mode = ?'), args.push(patch.mode === 'outline' ? 'outline' : 'prose'));
  if (patch.outline !== undefined) (sets.push('outline = ?'), args.push(JSON.stringify(patch.outline)));
  if (!sets.length) return;
  await d.run(`UPDATE story_nodes SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`, [...args, now(), id]);
  await touch(d, r.story_id);
}

export async function moveNode(d: SqlDriver, id: string, dir: -1 | 1): Promise<void> {
  const r = await d.first<Row>(`SELECT story_id, parent_id FROM story_nodes WHERE id = ?`, [id]);
  if (!r) return;
  const ids = await siblingIds(d, r.story_id, r.parent_id ?? null);
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await renumber(d, 'story_nodes', ids);
  await touch(d, r.story_id);
}

async function descendantIds(d: SqlDriver, id: string, alsoDeletedAt?: number): Promise<string[]> {
  const out: string[] = [];
  let frontier = [id];
  while (frontier.length) {
    const next: string[] = [];
    for (const p of frontier) {
      const rows = await d.all<Row>(
        alsoDeletedAt !== undefined ? `SELECT id FROM story_nodes WHERE parent_id = ? AND deleted_at = ?` : `SELECT id FROM story_nodes WHERE parent_id = ? AND deleted_at IS NULL`,
        alsoDeletedAt !== undefined ? [p, alsoDeletedAt] : [p],
      );
      for (const c of rows) if (!out.includes(c.id) && c.id !== id) (out.push(c.id), next.push(c.id));
    }
    frontier = next;
  }
  return out;
}

/** Move a node to the end of a folder. False when that would put a folder inside itself. */
export async function moveInto(d: SqlDriver, id: string, folderId: string): Promise<boolean> {
  if (id === folderId) return false;
  const [n, f] = await Promise.all([getNode(d, id), getNode(d, folderId)]);
  if (!n || !f || f.kind !== 'folder' || f.storyId !== n.storyId) return false;
  if ((await descendantIds(d, id)).includes(folderId)) return false;
  const old = n.parentId;
  await d.run(`UPDATE story_nodes SET parent_id = ?, sort = ?, updated_at = ? WHERE id = ?`, [folderId, 1e9, now(), id]);
  await renumber(d, 'story_nodes', await siblingIds(d, n.storyId, folderId));
  await renumber(d, 'story_nodes', await siblingIds(d, n.storyId, old));
  await touch(d, n.storyId);
  return true;
}

/** Move a node out of its folder, to just after that folder. */
export async function moveOut(d: SqlDriver, id: string): Promise<boolean> {
  const n = await getNode(d, id);
  if (!n || !n.parentId) return false;
  const parent = await d.first<Row>(`SELECT parent_id FROM story_nodes WHERE id = ?`, [n.parentId]);
  const to: string | null = parent?.parent_id ?? null;
  await d.run(`UPDATE story_nodes SET parent_id = ?, updated_at = ? WHERE id = ?`, [to, now(), id]);
  const ids = (await siblingIds(d, n.storyId, to)).filter((x) => x !== id);
  const at = ids.indexOf(n.parentId);
  ids.splice(at < 0 ? ids.length : at + 1, 0, id);
  await renumber(d, 'story_nodes', ids);
  await renumber(d, 'story_nodes', await siblingIds(d, n.storyId, n.parentId));
  await touch(d, n.storyId);
  return true;
}

/** Delete a node; a folder takes everything inside it along. */
export async function deleteNode(d: SqlDriver, id: string): Promise<void> {
  const r = await d.first<Row>(`SELECT story_id FROM story_nodes WHERE id = ?`, [id]);
  if (!r) return;
  const at = now();
  for (const x of [id, ...(await descendantIds(d, id))]) await d.run(`UPDATE story_nodes SET deleted_at = ?, updated_at = ? WHERE id = ?`, [at, at, x]);
  await touch(d, r.story_id);
}

/** Undo a delete: the node and what was deleted along with it. */
export async function restoreNode(d: SqlDriver, id: string): Promise<void> {
  const r = await d.first<Row>(`SELECT story_id, deleted_at FROM story_nodes WHERE id = ?`, [id]);
  if (!r || r.deleted_at == null) return;
  const at = now();
  for (const x of [id, ...(await descendantIds(d, id, r.deleted_at))]) await d.run(`UPDATE story_nodes SET deleted_at = NULL, updated_at = ? WHERE id = ?`, [at, x]);
  await touch(d, r.story_id);
}

// ---- versions

export async function saveVersion(d: SqlDriver, nodeId: string, label: string): Promise<void> {
  const r = await d.first<Row>(`SELECT prose, outline FROM story_nodes WHERE id = ?`, [nodeId]);
  if (!r) return;
  await d.run(`INSERT INTO story_versions (id, node_id, label, prose, outline, at) VALUES (?, ?, ?, ?, ?, ?)`, [newId(), nodeId, label.trim() || 'Saved version', r.prose, r.outline, now()]);
}

export async function listVersions(d: SqlDriver, nodeId: string): Promise<StoryVersion[]> {
  const rows = await d.all<Row>(`SELECT * FROM story_versions WHERE node_id = ? ORDER BY at DESC, rowid DESC`, [nodeId]);
  return rows.map((r) => ({ id: r.id, nodeId: r.node_id, label: r.label, prose: r.prose, outline: parseOutline(r.outline), at: r.at }));
}

/** Put a version back; what was there is kept as a version first. */
export async function restoreVersion(d: SqlDriver, versionId: string): Promise<void> {
  const v = await d.first<Row>(`SELECT * FROM story_versions WHERE id = ?`, [versionId]);
  if (!v) return;
  await saveVersion(d, v.node_id, 'Before restoring');
  await updateNode(d, v.node_id, { prose: v.prose, outline: parseOutline(v.outline) });
}

// ---- plot map

/**
 * Apply a planned import (see core/stories/importText) in one transaction: each
 * changed section first keeps its old text as a "Before import" version, then
 * takes the pasted prose; titles the story did not have become new sections at
 * the end of the manuscript.
 */
export async function applyImport(db: Db, storyId: string, plan: ImportPlan): Promise<{ updated: number; added: number }> {
  return db.tx(async (d) => {
    let updated = 0;
    let added = 0;
    for (const r of plan.rows) {
      if (r.kind === 'update') {
        await saveVersion(d, r.nodeId, 'Before import');
        await updateNode(d, r.nodeId, { prose: r.text, mode: 'prose' });
        updated++;
      } else if (r.kind === 'new') {
        const n = await addNode(d, storyId, { kind: 'section', title: r.title });
        await updateNode(d, n.id, { prose: r.text });
        added++;
      }
    }
    return { updated, added };
  });
}

export async function loadPlot(d: SqlDriver, storyId: string): Promise<Act[]> {
  const acts = await d.all<Row>(`SELECT * FROM plot_acts WHERE story_id = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [storyId]);
  const beats = acts.length
    ? await d.all<Row>(
        `SELECT * FROM plot_beats WHERE act_id IN (${acts.map(() => '?').join(',')}) AND deleted_at IS NULL ORDER BY sort, created_at, rowid`,
        acts.map((a) => a.id),
      )
    : [];
  return acts.map((a) => ({ id: a.id, storyId: a.story_id, title: a.title, beats: beats.filter((b) => b.act_id === a.id).map(beatFrom) }));
}

export async function addAct(d: SqlDriver, storyId: string, title: string): Promise<{ id: string }> {
  const id = newId();
  const at = now();
  const n = (await d.first<Row>(`SELECT COUNT(*) AS n FROM plot_acts WHERE story_id = ? AND deleted_at IS NULL`, [storyId]))!.n;
  await d.run(`INSERT INTO plot_acts (id, story_id, title, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`, [id, storyId, title.trim() || `Act ${n + 1}`, n, at, at]);
  await touch(d, storyId);
  return { id };
}

export async function renameAct(d: SqlDriver, id: string, title: string): Promise<void> {
  await d.run(`UPDATE plot_acts SET title = ?, updated_at = ? WHERE id = ?`, [title.trim() || 'Act', now(), id]);
}

export async function moveAct(d: SqlDriver, id: string, dir: -1 | 1): Promise<void> {
  const r = await d.first<Row>(`SELECT story_id FROM plot_acts WHERE id = ?`, [id]);
  if (!r) return;
  const ids = (await d.all<Row>(`SELECT id FROM plot_acts WHERE story_id = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [r.story_id])).map((x) => x.id);
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await renumber(d, 'plot_acts', ids);
}

export async function deleteAct(d: SqlDriver, id: string): Promise<void> {
  const at = now();
  await d.run(`UPDATE plot_acts SET deleted_at = ?, updated_at = ? WHERE id = ?`, [at, at, id]);
  await d.run(`UPDATE plot_beats SET deleted_at = ?, updated_at = ? WHERE act_id = ? AND deleted_at IS NULL`, [at, at, id]);
}

export async function restoreAct(d: SqlDriver, id: string): Promise<void> {
  const r = await d.first<Row>(`SELECT deleted_at FROM plot_acts WHERE id = ?`, [id]);
  if (!r || r.deleted_at == null) return;
  const at = now();
  await d.run(`UPDATE plot_beats SET deleted_at = NULL, updated_at = ? WHERE act_id = ? AND deleted_at = ?`, [at, id, r.deleted_at]);
  await d.run(`UPDATE plot_acts SET deleted_at = NULL, updated_at = ? WHERE id = ?`, [at, id]);
}

/** Replace nothing: add the template's acts and beats after whatever is there. */
export async function applyTemplate(d: SqlDriver, storyId: string, templateId: string): Promise<void> {
  const t = templateById(templateId);
  for (const a of t.acts) {
    const act = await addAct(d, storyId, a.title);
    for (const b of a.beats) await addBeat(d, act.id, { title: b.title, kind: b.kind });
  }
}

async function beatIds(d: SqlDriver, actId: string): Promise<string[]> {
  return (await d.all<Row>(`SELECT id FROM plot_beats WHERE act_id = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [actId])).map((x) => x.id);
}

export async function addBeat(d: SqlDriver, actId: string, opts: { title: string; kind?: BeatKind; tension?: number }): Promise<Beat> {
  const id = newId();
  const at = now();
  const kind = opts.kind ?? 'custom';
  const n = (await beatIds(d, actId)).length;
  await d.run(`INSERT INTO plot_beats (id, act_id, title, kind, tension, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
    id,
    actId,
    opts.title.trim() || 'Beat',
    kind,
    clampTension(opts.tension ?? KIND_TENSION[kind]),
    n,
    at,
    at,
  ]);
  return beatFrom((await d.first<Row>(`SELECT * FROM plot_beats WHERE id = ?`, [id]))!);
}

export async function getBeat(d: SqlDriver, id: string): Promise<Beat | null> {
  const r = await d.first<Row>(`SELECT * FROM plot_beats WHERE id = ? AND deleted_at IS NULL`, [id]);
  return r ? beatFrom(r) : null;
}

export async function updateBeat(d: SqlDriver, id: string, patch: Partial<{ title: string; kind: BeatKind; tension: number; notes: string }>): Promise<void> {
  const sets: string[] = [];
  const args: SqlParam[] = [];
  if (patch.title !== undefined) (sets.push('title = ?'), args.push(patch.title.trim() || 'Beat'));
  if (patch.kind !== undefined) (sets.push('kind = ?'), args.push(BEAT_KINDS.includes(patch.kind) ? patch.kind : 'custom'));
  if (patch.tension !== undefined) (sets.push('tension = ?'), args.push(clampTension(patch.tension)));
  if (patch.notes !== undefined) (sets.push('notes = ?'), args.push(patch.notes));
  if (!sets.length) return;
  await d.run(`UPDATE plot_beats SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`, [...args, now(), id]);
}

export async function moveBeat(d: SqlDriver, id: string, dir: -1 | 1): Promise<void> {
  const r = await d.first<Row>(`SELECT act_id FROM plot_beats WHERE id = ?`, [id]);
  if (!r) return;
  const ids = await beatIds(d, r.act_id);
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await renumber(d, 'plot_beats', ids);
}

export async function moveBeatToAct(d: SqlDriver, id: string, actId: string): Promise<void> {
  const r = await d.first<Row>(`SELECT act_id FROM plot_beats WHERE id = ?`, [id]);
  if (!r || r.act_id === actId) return;
  await d.run(`UPDATE plot_beats SET act_id = ?, sort = ?, updated_at = ? WHERE id = ?`, [actId, 1e9, now(), id]);
  await renumber(d, 'plot_beats', await beatIds(d, actId));
  await renumber(d, 'plot_beats', await beatIds(d, r.act_id));
}

export async function deleteBeat(d: SqlDriver, id: string): Promise<void> {
  await d.run(`UPDATE plot_beats SET deleted_at = ?, updated_at = ? WHERE id = ?`, [now(), now(), id]);
}
export async function restoreBeat(d: SqlDriver, id: string): Promise<void> {
  await d.run(`UPDATE plot_beats SET deleted_at = NULL, updated_at = ? WHERE id = ?`, [now(), id]);
}

// ---- links

async function findLink(d: SqlDriver, a: Ref, b: Ref): Promise<Row | null> {
  return d.first<Row>(
    `SELECT * FROM world_links WHERE (a_type = ? AND a_id = ? AND b_type = ? AND b_id = ?) OR (a_type = ? AND a_id = ? AND b_type = ? AND b_id = ?)`,
    [a.type, a.id, b.type, b.id, b.type, b.id, a.type, a.id],
  );
}

export async function link(d: SqlDriver, worldId: string, a: Ref, b: Ref): Promise<void> {
  if (a.type === b.type && a.id === b.id) return;
  const at = now();
  const got = await findLink(d, a, b);
  if (got) {
    if (got.deleted_at != null) await d.run(`UPDATE world_links SET deleted_at = NULL, updated_at = ? WHERE id = ?`, [at, got.id]);
    return;
  }
  await d.run(`INSERT INTO world_links (id, world_id, a_type, a_id, b_type, b_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [newId(), worldId, a.type, a.id, b.type, b.id, at, at]);
}

export async function unlink(d: SqlDriver, a: Ref, b: Ref): Promise<void> {
  const got = await findLink(d, a, b);
  if (got && got.deleted_at == null) await d.run(`UPDATE world_links SET deleted_at = ?, updated_at = ? WHERE id = ?`, [now(), now(), got.id]);
}

/** the other ends of every live link touching `ref` */
export async function linksOf(d: SqlDriver, ref: Ref): Promise<Ref[]> {
  const rows = await d.all<Row>(
    `SELECT a_type, a_id, b_type, b_id FROM world_links WHERE deleted_at IS NULL AND ((a_type = ? AND a_id = ?) OR (b_type = ? AND b_id = ?)) ORDER BY created_at, rowid`,
    [ref.type, ref.id, ref.type, ref.id],
  );
  return rows.map((r) => (r.a_type === ref.type && r.a_id === ref.id ? { type: r.b_type, id: r.b_id } : { type: r.a_type, id: r.a_id }));
}
