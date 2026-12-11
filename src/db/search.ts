/** Search one world: songs (title and lyrics), story sections, plot beats, comic panels and cast. */
import type { SqlDriver } from './driver';

type Row = Record<string, any>;

export type HitKind = 'song' | 'section' | 'beat' | 'panel' | 'cast';
export interface SearchHit {
  kind: HitKind;
  title: string;
  note: string;
  snippet: string;
  route: string;
}

/** the line of `text` holding `q`, trimmed around it */
export function snippetOf(text: string, q: string): string {
  const lower = q.toLowerCase();
  const line = text.split(/\n+/).find((l) => l.toLowerCase().includes(lower)) ?? '';
  const s = line.trim();
  if (s.length <= 120) return s;
  const i = Math.max(0, s.toLowerCase().indexOf(lower) - 40);
  return (i > 0 ? '…' : '') + s.slice(i, i + 110).trim() + '…';
}

export async function searchWorld(d: SqlDriver, worldId: string, query: string, limit = 60): Promise<SearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  const like = `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
  const out: SearchHit[] = [];

  const songs = await d.all<Row>(
    `SELECT s.id, s.title, (SELECT l.text FROM sections sc JOIN lines l ON l.section_id = sc.id WHERE sc.song_id = s.id AND l.text LIKE ? ESCAPE '\\' ORDER BY sc.sort, l.sort LIMIT 1) AS line
     FROM songs s WHERE s.world_id = ? AND s.deleted_at IS NULL AND (s.title LIKE ? ESCAPE '\\' OR line IS NOT NULL) ORDER BY s.updated_at DESC LIMIT ?`,
    [like, worldId, like, limit],
  );
  for (const r of songs) out.push({ kind: 'song', title: r.title || 'Untitled song', note: 'Song', snippet: r.line ? snippetOf(r.line, q) : '', route: `/song/${r.id}` });

  const sections = await d.all<Row>(
    `SELECT n.id, n.title, n.prose, n.outline, n.story_id, s.title AS story FROM story_nodes n JOIN stories s ON s.id = n.story_id
     WHERE s.world_id = ? AND s.deleted_at IS NULL AND n.deleted_at IS NULL AND (n.title LIKE ? ESCAPE '\\' OR n.prose LIKE ? ESCAPE '\\' OR n.outline LIKE ? ESCAPE '\\') LIMIT ?`,
    [worldId, like, like, like, limit],
  );
  for (const r of sections) {
    let outline = '';
    try {
      outline = (JSON.parse(r.outline) as { text: string }[]).map((o) => o.text).join('\n');
    } catch {
      /* not an outline */
    }
    out.push({ kind: 'section', title: r.title, note: r.story, snippet: snippetOf(`${r.prose}\n${outline}`, q), route: `/story/${r.story_id}/section/${r.id}` });
  }

  const beats = await d.all<Row>(
    `SELECT b.id, b.title, b.notes, a.title AS act, a.story_id FROM plot_beats b JOIN plot_acts a ON a.id = b.act_id JOIN stories s ON s.id = a.story_id
     WHERE s.world_id = ? AND s.deleted_at IS NULL AND a.deleted_at IS NULL AND b.deleted_at IS NULL AND (b.title LIKE ? ESCAPE '\\' OR b.notes LIKE ? ESCAPE '\\') LIMIT ?`,
    [worldId, like, like, limit],
  );
  for (const r of beats) out.push({ kind: 'beat', title: r.title, note: `Beat · ${r.act}`, snippet: snippetOf(r.notes, q), route: `/story/${r.story_id}/beat/${r.id}` });

  const comics = await d.all<Row>(`SELECT id, title FROM comics WHERE world_id = ? AND deleted_at IS NULL`, [worldId]);
  for (const cm of comics) {
    const pages = await d.all<Row>(`SELECT id FROM comic_pages WHERE comic_id = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [cm.id]);
    for (let i = 0; i < pages.length; i++) {
      const panels = await d.all<Row>(`SELECT id, description FROM comic_panels WHERE page_id = ? AND deleted_at IS NULL ORDER BY sort, created_at, rowid`, [pages[i].id]);
      for (let j = 0; j < panels.length; j++) {
        const line = await d.first<Row>(`SELECT text FROM comic_lines WHERE panel_id = ? AND deleted_at IS NULL AND text LIKE ? ESCAPE '\\' LIMIT 1`, [panels[j].id, like]);
        const inDesc = panels[j].description.toLowerCase().includes(q.toLowerCase());
        if (!inDesc && !line) continue;
        out.push({ kind: 'panel', title: `${cm.title}, page ${i + 1}, panel ${j + 1}`, note: 'Comic', snippet: snippetOf(inDesc ? panels[j].description : line!.text, q), route: `/comic/${cm.id}?page=${i + 1}` });
      }
    }
  }

  const cast = await d.all<Row>(
    `SELECT id, name, kind, role, description FROM world_entities WHERE world_id = ? AND (name LIKE ? ESCAPE '\\' OR role LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\') ORDER BY name COLLATE NOCASE`,
    [worldId, like, like, like],
  );
  for (const r of cast) out.push({ kind: 'cast', title: r.name, note: r.kind === 'place' ? 'Place' : 'Character', snippet: r.role || snippetOf(r.description, q), route: `/world/${worldId}/cast` });

  return out.slice(0, limit * 2);
}
