/**
 * Comic script exports: the standard full script (pages, numbered panels,
 * lettering numbered through each page), the per-character lettering list,
 * a printable version, and page warnings. Words are only counted, never written.
 */
import type { ComicFull, ComicLine } from '../../db/comics';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

function speaker(l: ComicLine, names: Record<string, string>): string {
  if (l.kind === 'caption') return 'CAPTION';
  if (l.kind === 'sfx') return 'SFX';
  const who = ((l.characterId && names[l.characterId]) || 'Unnamed').toUpperCase();
  return l.kind === 'thought' ? `${who} (thought)` : who;
}

function header(c: ComicFull): string[] {
  const panels = c.pages.reduce((n, p) => n + p.panels.length, 0);
  const out = [c.comic.title.toUpperCase(), `${plural(c.pages.length, 'page')} · ${plural(panels, 'panel')}`];
  if (c.comic.manga) out.push('Manga: read right to left');
  return out;
}

export function comicScript(c: ComicFull, names: Record<string, string>): string {
  const out = [...header(c), ''];
  c.pages.forEach((page, pi) => {
    out.push(`PAGE ${pi + 1} (${plural(page.panels.length, 'panel')})`);
    if (page.notes.trim()) out.push(`Note: ${page.notes.trim()}`);
    out.push('');
    let n = 0;
    page.panels.forEach((panel, i) => {
      out.push(`Panel ${i + 1}`);
      const framing = [panel.shot, panel.size].map((x) => x.trim()).filter(Boolean);
      if (framing.length) out.push(framing.map((x) => (x.endsWith('.') ? x : x + '.')).join(' '));
      if (panel.description.trim()) out.push(panel.description.trim());
      for (const l of panel.lines) if (l.text.trim()) out.push(`${++n}. ${speaker(l, names)}: ${l.text.trim()}`);
      out.push('');
    });
  });
  return out.join('\n');
}

/** Every line grouped by who says it (then captions, then SFX), marked page.panel. */
export function letteringList(c: ComicFull, names: Record<string, string>): string {
  const groups = new Map<string, string[]>();
  const add = (k: string, s: string) => (groups.get(k) ?? groups.set(k, []).get(k)!).push(s);
  c.pages.forEach((page, pi) =>
    page.panels.forEach((panel, i) => {
      for (const l of panel.lines) {
        if (!l.text.trim()) continue;
        const at = `  ${pi + 1}.${i + 1}  `;
        if (l.kind === 'caption') add('\u0001CAPTIONS', at + l.text.trim());
        else if (l.kind === 'sfx') add('\u0002SFX', at + l.text.trim());
        else add(((l.characterId && names[l.characterId]) || 'Unnamed').toUpperCase(), at + (l.kind === 'thought' ? '(thought) ' : '') + l.text.trim());
      }
    })
  );
  const keys = [...groups.keys()].sort((a, b) => {
    const rank = (k: string) => (k.startsWith('\u0001') ? 2 : k.startsWith('\u0002') ? 3 : k === 'UNNAMED' ? 1 : 0);
    return rank(a) - rank(b);
  });
  const out = [`LETTERING: ${c.comic.title.toUpperCase()}`, ''];
  for (const k of keys) out.push(k.replace(/^[\u0001\u0002]/, ''), ...groups.get(k)!, '');
  return out.join('\n');
}

/** Hints for one page from its panels' lettering word counts. */
export function pageWarnings(panels: { words: number }[]): string[] {
  const out: string[] = [];
  if (panels.length > 6) out.push(`${panels.length} panels: busy for one page (most pages hold 4 to 6)`);
  panels.forEach((p, i) => {
    if (p.words > 35) out.push(`Panel ${i + 1} has ${p.words} words of lettering: hard to fit (aim for under 35)`);
  });
  return out;
}

export const panelWords = (lines: ComicLine[]) => lines.reduce((n, l) => n + wordCount(l.text), 0);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A printable script (for PDF). */
export function scriptHtml(c: ComicFull, names: Record<string, string>): string {
  const body = c.pages
    .map((page, pi) => {
      let n = 0;
      const panels = page.panels
        .map((panel, i) => {
          const framing = [panel.shot, panel.size].filter((x) => x.trim()).join(' · ');
          const lines = panel.lines
            .filter((l) => l.text.trim())
            .map((l) => `<p class="l"><strong>${++n}. ${esc(speaker(l, names))}:</strong> ${esc(l.text.trim())}</p>`)
            .join('');
          return `<h3>Panel ${i + 1}</h3>${framing ? `<p class="f">${esc(framing)}</p>` : ''}${panel.description.trim() ? `<p>${esc(panel.description.trim())}</p>` : ''}${lines}`;
        })
        .join('');
      return `<section><h2>Page ${pi + 1}</h2>${page.notes.trim() ? `<p class="f">${esc(page.notes.trim())}</p>` : ''}${panels}</section>`;
    })
    .join('');
  const [title, ...meta] = header(c);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(c.comic.title)}</title><style>
body{font-family:Courier,monospace;font-size:12pt;margin:2cm;color:#111}h1{font-size:18pt}h2{border-bottom:1px solid #111;margin-top:28pt;font-size:14pt}h3{font-size:12pt;margin:14pt 0 4pt}.f{color:#555;font-style:italic}.l{margin:2pt 0 2pt 2em}section{page-break-before:always}section:first-of-type{page-break-before:auto}
</style></head><body><h1>${esc(title)}</h1><p class="f">${meta.map(esc).join(' · ')}</p>${body}</body></html>`;
}
