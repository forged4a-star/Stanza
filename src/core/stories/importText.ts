/**
 * Bring a manuscript typed elsewhere (a notes app, an exported file) back into a
 * story. The pasted text is split at lines that are a section's title on their
 * own ("Kitchen", "# Kitchen", "Kitchen:", "**Kitchen**"); the text under each
 * title becomes that section's new prose. Nothing here writes story text: it
 * only sorts the writer's own words into the sections they belong to.
 */
import { wordCount } from '../comics/script';

export interface ImportTarget {
  id: string;
  title: string;
  prose: string;
}

export type ImportRow =
  | { kind: 'update'; nodeId: string; title: string; before: number; after: number; text: string }
  | { kind: 'same'; nodeId: string; title: string; words: number }
  /** the title was there with nothing under it: the section is left as it is */
  | { kind: 'empty'; nodeId: string; title: string }
  | { kind: 'new'; title: string; words: number; text: string };

export interface ImportPlan {
  rows: ImportRow[];
  /** text before the first title, which is not imported */
  skipped: string;
  /** titles of sections that were not in the pasted text (left as they are) */
  missing: string[];
}

const key = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** A line written as a title: markdown hashes, bold markers and a trailing colon are dropped. */
function bareTitle(line: string): { text: string; marked: boolean } {
  let s = line.trim();
  const marked = /^#{1,6}\s+\S/.test(s);
  s = s.replace(/^#{1,6}\s+/, '');
  s = s.replace(/^(\*\*|__)(.+)\1$/, '$2');
  s = s.replace(/\s*:$/, '');
  return { text: s.trim(), marked };
}

const tidy = (lines: string[]) => lines.join('\n').replace(/^\s*\n/, '').replace(/\s+$/, '').replace(/^\n+/, '');
const same = (a: string, b: string) => a.replace(/\r\n/g, '\n').trim() === b.replace(/\r\n/g, '\n').trim();

export function planImport(text: string, sections: ImportTarget[], opts: { storyTitle?: string; folders?: string[] } = {}): ImportPlan {
  const byTitle = new Map<string, ImportTarget[]>();
  for (const s of sections) {
    const k = key(s.title);
    byTitle.set(k, [...(byTitle.get(k) ?? []), s]);
  }
  const ignore = new Set([...(opts.folders ?? []), ...(opts.storyTitle ? [opts.storyTitle] : [])].map(key).filter((k) => !byTitle.has(k)));
  const used = new Map<string, number>();

  type Part = { title: string; target: ImportTarget | null; lines: string[] };
  const parts: Part[] = [];
  const before: string[] = [];
  let cur: Part | null = null;

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const t = line.trim() ? bareTitle(line) : null;
    const k = t ? key(t.text) : '';
    if (t && k && ignore.has(k)) {
      // the story title or a folder name: it ends the section above but starts none
      cur = null;
      continue;
    }
    if (t && k && (byTitle.has(k) || t.marked)) {
      const list = byTitle.get(k) ?? [];
      const n = used.get(k) ?? 0;
      used.set(k, n + 1);
      const target = list[n] ?? null;
      cur = { title: target ? target.title : t.text, target, lines: [] };
      parts.push(cur);
      continue;
    }
    if (cur) cur.lines.push(line);
    else before.push(line);
  }

  const rows: ImportRow[] = parts.map((p) => {
    const body = tidy(p.lines);
    if (!p.target) return { kind: 'new', title: p.title, words: wordCount(body), text: body };
    if (!body.trim()) return { kind: 'empty', nodeId: p.target.id, title: p.target.title };
    if (same(body, p.target.prose)) return { kind: 'same', nodeId: p.target.id, title: p.target.title, words: wordCount(body) };
    return { kind: 'update', nodeId: p.target.id, title: p.target.title, before: wordCount(p.target.prose), after: wordCount(body), text: body };
  });
  const touched = new Set(rows.flatMap((r) => (r.kind === 'new' ? [] : [r.nodeId])));
  return {
    rows,
    skipped: tidy(before).trim(),
    missing: sections.filter((s) => !touched.has(s.id)).map((s) => s.title),
  };
}

/** One line for the button and the toast, e.g. "Update 3 sections, add 1". */
export function importSummary(plan: ImportPlan): string {
  const up = plan.rows.filter((r) => r.kind === 'update').length;
  const add = plan.rows.filter((r) => r.kind === 'new').length;
  const bits = [up ? `update ${up} section${up === 1 ? '' : 's'}` : '', add ? `add ${add}${up ? '' : ` section${add === 1 ? '' : 's'}`}` : ''].filter(Boolean);
  const s = bits.join(', ');
  return s ? s[0].toUpperCase() + s.slice(1) : 'Nothing to change';
}
