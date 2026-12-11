/**
 * Story helpers that only arrange and count what the writer typed: exports in
 * reading order, goal progress, the tension line across the plot map, and
 * where a character's name appears.
 */
import type { Act, OutlineItem, StoryNode } from '../../db/stories';

const outlineText = (items: OutlineItem[]) => items.map((o) => `${'  '.repeat(o.depth)}- ${o.text}`).join('\n');
const body = (n: StoryNode) => (n.mode === 'outline' ? outlineText(n.outline) : n.prose.trim());

function walk(tree: StoryNode[], fn: (n: StoryNode, depth: number) => void, depth = 0) {
  for (const n of tree) {
    fn(n, depth);
    walk(n.children, fn, depth + 1);
  }
}

export function manuscriptText(title: string, tree: StoryNode[]): string {
  const out: string[] = [title.toUpperCase(), ''];
  walk(tree, (n) => {
    if (n.kind === 'folder') out.push('', n.title.toUpperCase(), '');
    else {
      out.push(n.title, '');
      const b = body(n);
      if (b) out.push(b, '');
    }
  });
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function manuscriptMarkdown(title: string, tree: StoryNode[]): string {
  const out: string[] = [`# ${title}`, ''];
  walk(tree, (n, depth) => {
    out.push(`${'#'.repeat(Math.min(6, depth + 2))} ${n.title}`, '');
    if (n.kind === 'section') {
      const b = body(n);
      if (b) out.push(b, '');
    }
  });
  return out.join('\n').trim() + '\n';
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function manuscriptHtml(title: string, tree: StoryNode[]): string {
  const parts: string[] = [];
  walk(tree, (n, depth) => {
    const h = Math.min(6, depth + 2);
    parts.push(`<h${h}>${esc(n.title)}</h${h}>`);
    if (n.kind !== 'section') return;
    if (n.mode === 'outline') parts.push(`<ul>${n.outline.map((o) => `<li style="margin-left:${o.depth * 18}px">${esc(o.text)}</li>`).join('')}</ul>`);
    else
      for (const p of n.prose.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)) parts.push(`<p>${esc(p).replace(/\n/g, '<br>')}</p>`);
  });
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font-family:Georgia,serif;max-width:640px;margin:40px auto;line-height:1.6;color:#111;padding:0 16px}
h1{font-size:28px;margin-bottom:32px}h2{font-size:20px;margin-top:40px;page-break-before:auto}h3,h4,h5,h6{font-size:16px;margin-top:28px}
p{margin:0 0 12px;text-indent:0}
</style></head><body><h1>${esc(title)}</h1>${parts.join('\n')}</body></html>`;
}

export const goalProgress = (words: number, goal: number) => (goal > 0 ? Math.min(1, words / goal) : 0);

export interface TensionPoint {
  beatId: string;
  /** index of the act the beat is in */
  act: number;
  /** 0..1 across the whole story */
  x: number;
  /** 0..1, from tension 0..10 */
  y: number;
}

/** every beat in story order, spaced evenly, so the line reads left to right */
export function tensionPoints(acts: Act[]): TensionPoint[] {
  const all = acts.flatMap((a, i) => a.beats.map((b) => ({ b, i })));
  const n = all.length;
  return all.map(({ b, i }, k) => ({ beatId: b.id, act: i, x: n === 1 ? 0.5 : k / (n - 1), y: Math.max(0, Math.min(10, b.tension)) / 10 }));
}

export interface Appearance {
  nodeId: string;
  title: string;
  snippet: string;
}

/** sections where `name` appears as a whole word (prose or outline), with the line it is in */
export function appearances(name: string, tree: StoryNode[]): Appearance[] {
  const q = name.trim();
  if (!q) return [];
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu');
  const out: Appearance[] = [];
  walk(tree, (n) => {
    if (n.kind !== 'section') return;
    const lines = [...n.prose.split(/\n+/), ...n.outline.map((o) => o.text)];
    const hit = lines.find((l) => re.test(l));
    if (hit) out.push({ nodeId: n.id, title: n.title, snippet: hit.trim().length > 120 ? hit.trim().slice(0, 117) + '…' : hit.trim() });
  });
  return out;
}
