/**
 * The Study shelf: songs by other people, pasted in to learn from. They live
 * in their own table so they never mix with the writer's songs, goals, stats
 * or Home. Deletes are soft for undo and sync.
 */
import { newId } from '../core/util/id';
import type { SqlDriver, SqlParam } from './driver';

type Row = Record<string, any>;

export interface Study {
  id: string;
  title: string;
  artist: string;
  text: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}
export interface StudySummary extends Study {
  lines: number;
}

let last = 0;
const now = () => (last = Math.max(Date.now(), last + 1));
const from = (r: Row): Study => ({ id: r.id, title: r.title, artist: r.artist ?? '', text: r.text ?? '', notes: r.notes ?? '', createdAt: r.created_at, updatedAt: r.updated_at });
const lineCount = (text: string) => text.split(/\r?\n/).filter((l) => l.trim() && !/^\s*\[.*\]\s*$/.test(l) && !/^\s*title\s*[:\-]/i.test(l)).length;

/** a title from "Title: …" or the first written line */
export function titleFrom(text: string): string {
  const rows = text.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  const t = rows[0] ? /^title\s*[:\-]\s*(.+)$/i.exec(rows[0]) : null;
  if (t) return t[1].trim();
  const first = rows.find((r) => !/^\[.*\]$/.test(r));
  return first ? first.slice(0, 60) : '';
}

export async function listStudies(d: SqlDriver): Promise<StudySummary[]> {
  const rows = await d.all<Row>(`SELECT * FROM studies WHERE deleted_at IS NULL ORDER BY updated_at DESC`);
  return rows.map((r) => ({ ...from(r), lines: lineCount(r.text ?? '') }));
}

export async function getStudy(d: SqlDriver, id: string): Promise<Study | null> {
  const r = await d.first<Row>(`SELECT * FROM studies WHERE id = ? AND deleted_at IS NULL`, [id]);
  return r ? from(r) : null;
}

export async function addStudy(d: SqlDriver, opts: { title: string; artist?: string; text: string }): Promise<Study> {
  const id = newId();
  const at = now();
  const title = opts.title.trim() || titleFrom(opts.text) || 'Untitled study';
  await d.run(`INSERT INTO studies (id, title, artist, text, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`, [id, title, (opts.artist ?? '').trim(), opts.text, at, at]);
  return (await getStudy(d, id))!;
}

export async function updateStudy(d: SqlDriver, id: string, patch: Partial<Pick<Study, 'title' | 'artist' | 'text' | 'notes'>>): Promise<void> {
  const sets: string[] = [];
  const args: SqlParam[] = [];
  if (patch.title !== undefined) (sets.push('title = ?'), args.push(patch.title.trim() || 'Untitled study'));
  if (patch.artist !== undefined) (sets.push('artist = ?'), args.push(patch.artist.trim()));
  if (patch.text !== undefined) (sets.push('text = ?'), args.push(patch.text));
  if (patch.notes !== undefined) (sets.push('notes = ?'), args.push(patch.notes));
  if (!sets.length) return;
  await d.run(`UPDATE studies SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`, [...args, now(), id]);
}

export const deleteStudy = (d: SqlDriver, id: string) => d.run(`UPDATE studies SET deleted_at = ?, updated_at = ? WHERE id = ?`, [now(), now(), id]);
export const restoreStudy = (d: SqlDriver, id: string) => d.run(`UPDATE studies SET deleted_at = NULL, updated_at = ? WHERE id = ?`, [now(), id]);
