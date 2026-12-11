/**
 * What a link points at, for showing it: a label, a short note, and where
 * tapping it goes. Links whose far end was deleted are left out.
 */
import type { SqlDriver } from '../../db/driver';
import { linksOf, type LinkType, type Ref } from '../../db/stories';
import { BEAT_LABEL } from '../../core/stories/templates';

type Row = Record<string, any>;

export interface LinkView {
  ref: Ref;
  label: string;
  note: string;
  route: string;
  icon: 'book-outline' | 'document-text-outline' | 'flag-outline' | 'musical-notes-outline' | 'grid-outline' | 'person-outline' | 'location-outline';
}

export const TYPE_NAME: Record<LinkType, string> = { story: 'Story', section: 'Section', beat: 'Beat', song: 'Song', comic: 'Comic', comic_page: 'Comic page', character: 'Character', place: 'Place' };

export async function describeRef(d: SqlDriver, ref: Ref): Promise<LinkView | null> {
  switch (ref.type) {
    case 'section': {
      const r = await d.first<Row>(`SELECT n.title, n.story_id, s.title AS story FROM story_nodes n JOIN stories s ON s.id = n.story_id WHERE n.id = ? AND n.deleted_at IS NULL AND s.deleted_at IS NULL`, [ref.id]);
      return r ? { ref, label: r.title, note: `Section · ${r.story}`, route: `/story/${r.story_id}/section/${ref.id}`, icon: 'document-text-outline' } : null;
    }
    case 'beat': {
      const r = await d.first<Row>(
        `SELECT b.title, b.kind, a.title AS act, a.story_id, s.title AS story FROM plot_beats b JOIN plot_acts a ON a.id = b.act_id JOIN stories s ON s.id = a.story_id WHERE b.id = ? AND b.deleted_at IS NULL AND a.deleted_at IS NULL AND s.deleted_at IS NULL`,
        [ref.id],
      );
      return r ? { ref, label: r.title, note: `${BEAT_LABEL[r.kind as keyof typeof BEAT_LABEL] ?? 'Beat'} · ${r.act} · ${r.story}`, route: `/story/${r.story_id}/beat/${ref.id}`, icon: 'flag-outline' } : null;
    }
    case 'story': {
      const r = await d.first<Row>(`SELECT title FROM stories WHERE id = ? AND deleted_at IS NULL`, [ref.id]);
      return r ? { ref, label: r.title, note: 'Story', route: `/story/${ref.id}`, icon: 'book-outline' } : null;
    }
    case 'song': {
      const r = await d.first<Row>(`SELECT title FROM songs WHERE id = ? AND deleted_at IS NULL`, [ref.id]);
      return r ? { ref, label: r.title || 'Untitled song', note: 'Song', route: `/song/${ref.id}`, icon: 'musical-notes-outline' } : null;
    }
    case 'comic': {
      const r = await d.first<Row>(`SELECT title FROM comics WHERE id = ? AND deleted_at IS NULL`, [ref.id]);
      return r ? { ref, label: r.title, note: 'Comic', route: `/comic/${ref.id}`, icon: 'grid-outline' } : null;
    }
    case 'comic_page': {
      const r = await d.first<Row>(`SELECT p.comic_id, c.title FROM comic_pages p JOIN comics c ON c.id = p.comic_id WHERE p.id = ? AND p.deleted_at IS NULL AND c.deleted_at IS NULL`, [ref.id]);
      if (!r) return null;
      const ids = (await d.all<Row>(`SELECT id FROM comic_pages WHERE comic_id = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [r.comic_id])).map((x) => x.id);
      const n = ids.indexOf(ref.id) + 1;
      return { ref, label: `${r.title}, page ${n}`, note: 'Comic page', route: `/comic/${r.comic_id}?page=${n}`, icon: 'grid-outline' };
    }
    case 'character':
    case 'place': {
      const r = await d.first<Row>(`SELECT name, world_id FROM world_entities WHERE id = ?`, [ref.id]);
      return r ? { ref, label: r.name, note: TYPE_NAME[ref.type], route: `/world/${r.world_id}/cast`, icon: ref.type === 'place' ? 'location-outline' : 'person-outline' } : null;
    }
  }
  return null;
}

/** every live link of `ref`, described, in the order they were made */
export async function linkViews(d: SqlDriver, ref: Ref): Promise<LinkView[]> {
  const out: LinkView[] = [];
  for (const r of await linksOf(d, ref)) {
    const v = await describeRef(d, r);
    if (v) out.push(v);
  }
  return out;
}

/** things in a world that a link can point at, for a picker */
export async function linkTargets(d: SqlDriver, worldId: string, type: LinkType): Promise<{ id: string; label: string }[]> {
  switch (type) {
    case 'section':
      return (
        await d.all<Row>(
          `SELECT n.id, n.title, s.title AS story FROM story_nodes n JOIN stories s ON s.id = n.story_id WHERE s.world_id = ? AND n.kind = 'section' AND n.deleted_at IS NULL AND s.deleted_at IS NULL ORDER BY s.title, n.story_id, n.sort`,
          [worldId],
        )
      ).map((r) => ({ id: r.id, label: `${r.title} · ${r.story}` }));
    case 'beat':
      return (
        await d.all<Row>(
          `SELECT b.id, b.title, a.title AS act, s.title AS story FROM plot_beats b JOIN plot_acts a ON a.id = b.act_id JOIN stories s ON s.id = a.story_id WHERE s.world_id = ? AND b.deleted_at IS NULL AND a.deleted_at IS NULL AND s.deleted_at IS NULL ORDER BY s.title, a.sort, b.sort`,
          [worldId],
        )
      ).map((r) => ({ id: r.id, label: `${r.title} · ${r.act}` }));
    case 'song':
      return (await d.all<Row>(`SELECT id, title FROM songs WHERE world_id = ? AND deleted_at IS NULL ORDER BY title COLLATE NOCASE`, [worldId])).map((r) => ({ id: r.id, label: r.title || 'Untitled song' }));
    case 'comic_page': {
      const rows = await d.all<Row>(
        `SELECT p.id, p.comic_id, c.title FROM comic_pages p JOIN comics c ON c.id = p.comic_id WHERE c.world_id = ? AND p.deleted_at IS NULL AND c.deleted_at IS NULL ORDER BY c.title, p.comic_id, p.sort, p.created_at, p.rowid`,
        [worldId],
      );
      const count: Record<string, number> = {};
      return rows.map((r) => ({ id: r.id, label: `${r.title}, page ${(count[r.comic_id] = (count[r.comic_id] ?? 0) + 1)}` }));
    }
    case 'character':
    case 'place':
      return (await d.all<Row>(`SELECT id, name FROM world_entities WHERE world_id = ? AND kind = ? ORDER BY name COLLATE NOCASE`, [worldId, type])).map((r) => ({ id: r.id, label: r.name }));
    default:
      return [];
  }
}
