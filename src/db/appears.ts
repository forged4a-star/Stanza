/**
 * Where a character or place turns up in a world: story sections and song
 * lyrics that use the name, and comic pages where a character speaks or is
 * named. Found by matching, never guessed.
 */
import { appearances } from '../core/stories/manuscript';
import type { SqlDriver } from './driver';
import { listStories, loadTree } from './stories';
import type { WorldEntity } from './worlds';

type Row = Record<string, any>;

export interface Appearance {
  label: string;
  note: string;
  snippet: string;
  route: string;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function appearsIn(d: SqlDriver, worldId: string, e: Pick<WorldEntity, 'id' | 'name'>): Promise<Appearance[]> {
  const name = e.name.trim();
  if (!name) return [];
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])${esc(name)}($|[^\\p{L}\\p{N}])`, 'iu');
  const out: Appearance[] = [];

  for (const st of await listStories(d, worldId)) {
    for (const a of appearances(name, await loadTree(d, st.id))) out.push({ label: a.title, note: st.title, snippet: a.snippet, route: `/story/${st.id}/section/${a.nodeId}` });
  }

  const comics = await d.all<Row>(`SELECT id, title FROM comics WHERE world_id = ? AND deleted_at IS NULL ORDER BY title COLLATE NOCASE`, [worldId]);
  for (const cm of comics) {
    const pages = await d.all<Row>(`SELECT id FROM comic_pages WHERE comic_id = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [cm.id]);
    for (let i = 0; i < pages.length; i++) {
      const rows = await d.all<Row>(
        `SELECT p.description, l.text, l.character_id FROM comic_panels p LEFT JOIN comic_lines l ON l.panel_id = p.id AND l.deleted_at IS NULL WHERE p.page_id = ? AND p.deleted_at IS NULL`,
        [pages[i].id],
      );
      const spoken = rows.filter((r) => r.character_id === e.id);
      const named = rows.find((r) => re.test(r.description ?? '') || re.test(r.text ?? ''));
      if (!spoken.length && !named) continue;
      out.push({
        label: `${cm.title}, page ${i + 1}`,
        note: spoken.length ? `Speaks ${spoken.length} line${spoken.length === 1 ? '' : 's'}` : 'Named',
        snippet: (spoken[0]?.text || (named && (re.test(named.text ?? '') ? named.text : named.description)) || '').trim(),
        route: `/comic/${cm.id}?page=${i + 1}`,
      });
    }
  }

  const songLines = await d.all<Row>(
    `SELECT s.id, s.title, l.text FROM songs s JOIN sections sc ON sc.song_id = s.id JOIN lines l ON l.section_id = sc.id WHERE s.world_id = ? AND s.deleted_at IS NULL AND l.text LIKE ? ORDER BY s.title COLLATE NOCASE, sc.sort, l.sort`,
    [worldId, `%${name}%`],
  );
  const seen = new Set<string>();
  for (const r of songLines) {
    if (seen.has(r.id) || !re.test(r.text)) continue;
    seen.add(r.id);
    out.push({ label: r.title || 'Untitled song', note: 'Song', snippet: r.text.trim(), route: `/song/${r.id}` });
  }
  return out;
}
