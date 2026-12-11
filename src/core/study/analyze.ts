/**
 * Learning mode: read a song someone else wrote and show how it works:
 * structure and repeats, the hook, end-rhyme schemes, themes (from the words
 * actually used), and where pressure builds and releases. Offline rules
 * only; it explains, it never writes or rewrites lyrics.
 */
import { importLyrics } from '../lyrics/importText';
import { sectionDisplayNames, type SectionKind } from '../model';
import { FUNCTION_WORDS, analyzeLine } from '../phonetics/line';
import { pronounce, rhymeKey } from '../phonetics/pronounce';
import { THEMES } from './themes';

export interface StudySection {
  label: string;
  kind: SectionKind;
  lines: string[];
  /** earlier section with the same lines, by index */
  repeatOf: number | null;
  /** end-rhyme letters, one per line ('-' for a blank line) */
  scheme: string;
  /** average syllables per line */
  syllables: number;
  /** 0..1, how hard this section pushes */
  pressure: number;
}
export interface StudyLine {
  section: number;
  text: string;
  pressure: number;
}
export interface ThemeHit {
  id: string;
  name: string;
  words: { word: string; count: number }[];
  count: number;
}
export type MomentKind = 'rise' | 'peak' | 'release';
export interface Moment {
  kind: MomentKind;
  section: number;
  /** plain reasons, e.g. "shorter lines", "more repetition" */
  why: string[];
}
export interface StudyAnalysis {
  sections: StudySection[];
  lines: StudyLine[];
  structure: { form: string; sectionCount: number; lineCount: number; words: number; uniqueWords: number; hook: { text: string; count: number } | null };
  themes: ThemeHit[];
  keywords: { word: string; count: number }[];
  moments: Moment[];
  notes: string[];
}

const LETTER: Record<SectionKind, string> = { intro: 'I', verse: 'V', pre: 'P', chorus: 'C', post: 'T', bridge: 'B', outro: 'O', custom: 'X' };
export const KIND_NAME: Record<SectionKind, string> = { intro: 'intro', verse: 'verse', pre: 'pre-chorus', chorus: 'chorus', post: 'post-chorus', bridge: 'bridge', outro: 'outro', custom: 'section' };
const KIND_BIAS: Record<SectionKind, number> = { intro: -0.15, verse: 0, pre: 0.08, chorus: 0.12, post: 0.05, bridge: 0.08, outro: -0.15, custom: 0 };

/** strong, urgent or absolute words that push a line */
const INTENSE = new Set(
  'never always forever nothing everything all now tonight burn burning burned fire fight die dying dead blood scream screaming break breaking broke run running fall falling crash kill hate rage war storm cry crying bleed bleeding lose losing lost gone alive wild need cant wont dont stop'.split(' '),
);
/** verbs that often start a direct command or plea */
const COMMANDS = new Set('come go tell take give hold let dont stay run leave look listen stop say show wake turn get bring call save'.split(' '));
/** common verbs that carry no theme, left out of keywords */
const PLAIN = new Set('come go get got let make made know knew say said take took see saw want keep kept gonna wanna gotta yeah oh ooh ah hey like just one every still way thing things'.split(' '));

const words = (s: string) => (s.toLowerCase().replace(/[’']/g, '').match(/[a-z]+/g) ?? []);
const norm = (s: string) => words(s).join(' ');
const stem = (w: string) => (w.length > 5 && w.endsWith('ing') ? w.slice(0, -3) : w.length > 4 && w.endsWith('ed') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

function endKey(line: string): string | null {
  const w = words(line).pop();
  if (!w) return null;
  const p = pronounce(w);
  const k = p.prons[0] ? rhymeKey(p.prons[0]) : null;
  return k ?? `~${w.slice(-3)}`;
}

/** end-rhyme letters for a run of lines: perfect rhymes share a letter */
export function rhymeScheme(lines: string[]): string {
  const keys: string[] = [];
  let out = '';
  for (const l of lines) {
    const k = endKey(l);
    if (!k) {
      out += '-';
      continue;
    }
    let i = keys.indexOf(k);
    if (i < 0) i = keys.push(k) - 1;
    out += String.fromCharCode(65 + (i % 26));
  }
  return out;
}

interface Feat {
  short: number;
  repeat: number;
  echo: number;
  strong: number;
  command: number;
}
const FEAT_WEIGHT: Feat = { short: 0.25, repeat: 0.2, echo: 0.15, strong: 0.25, command: 0.1 };
const FEAT_UP: Record<keyof Feat, string> = { short: 'shorter lines', repeat: 'more repeated lines', echo: 'words echo line to line', strong: 'stronger, more urgent words', command: 'direct commands or pleas' };
const FEAT_DOWN: Record<keyof Feat, string> = { short: 'longer lines', repeat: 'fewer repeats', echo: 'less echo between lines', strong: 'calmer words', command: 'fewer commands' };

export function analyzeStudy(raw: string): StudyAnalysis {
  const imported = importLyrics(raw);
  const kept = imported.sections.map((s) => ({ label: s.label, kind: s.kind, lines: s.lines.map((l) => l.text).filter((t) => t.trim()) })).filter((s) => s.lines.length);
  // "Verse 1", "Pre-Chorus", "Chorus": the names the rest of the app uses
  const names = sectionDisplayNames(kept);
  const secs = kept.map((s, i) => ({ ...s, label: names[i] }));
  const flat = secs.flatMap((s, si) => s.lines.map((text) => ({ si, text, n: norm(text) })));

  // repeats and the hook
  const counts = new Map<string, number>();
  for (const l of flat) if (l.n) counts.set(l.n, (counts.get(l.n) ?? 0) + 1);
  let hook: { text: string; count: number } | null = null;
  for (const l of flat) {
    const c = counts.get(l.n) ?? 0;
    if (c >= 2 && (!hook || c > hook.count)) hook = { text: l.text.trim(), count: c };
  }

  // per-line features
  const syl = flat.map((l) => Math.max(1, analyzeLine(l.text).syllables.length));
  const lo = Math.min(...syl);
  const hi = Math.max(...syl);
  const feats: Feat[] = flat.map((l, i) => {
    const w = words(l.text);
    const prev = i > 0 && flat[i - 1].si === l.si ? new Set(words(flat[i - 1].text)) : new Set<string>();
    const self = w.length ? 1 - new Set(w).size / w.length : 0;
    const overlap = w.length ? w.filter((x) => prev.has(x)).length / w.length : 0;
    const strong = w.filter((x) => INTENSE.has(x) || INTENSE.has(stem(x))).length;
    return {
      short: hi > lo ? 1 - (syl[i] - lo) / (hi - lo) : 0.5,
      repeat: (counts.get(l.n) ?? 0) >= 2 ? 1 : 0,
      echo: Math.min(1, Math.max(self * 2, overlap)),
      strong: Math.min(1, strong * 0.5 + (/!/.test(l.text) ? 0.25 : 0)),
      command: COMMANDS.has(w[0] ?? '') || COMMANDS.has(w[1] ?? '') ? 1 : 0,
    } satisfies Feat;
  });
  const linePressure = flat.map((l, i) => {
    let v = KIND_BIAS[secs[l.si].kind];
    for (const k of Object.keys(FEAT_WEIGHT) as (keyof Feat)[]) v += feats[i][k] * FEAT_WEIGHT[k];
    return Math.max(0, Math.min(1, v));
  });

  const sectionFeat = (si: number): Feat => {
    const idx = flat.map((l, i) => (l.si === si ? i : -1)).filter((i) => i >= 0);
    const avg = (k: keyof Feat) => idx.reduce((n, i) => n + feats[i][k], 0) / Math.max(1, idx.length);
    return { short: avg('short'), repeat: avg('repeat'), echo: avg('echo'), strong: avg('strong'), command: avg('command') };
  };

  const sections: StudySection[] = secs.map((s, si) => {
    const idx = flat.map((l, i) => (l.si === si ? i : -1)).filter((i) => i >= 0);
    const key = s.lines.map(norm).join('\n');
    const repeatOf = secs.findIndex((o, oi) => oi < si && o.lines.map(norm).join('\n') === key);
    return {
      label: s.label,
      kind: s.kind,
      lines: s.lines,
      repeatOf: repeatOf >= 0 ? repeatOf : null,
      scheme: rhymeScheme(s.lines),
      syllables: idx.reduce((n, i) => n + syl[i], 0) / Math.max(1, idx.length),
      pressure: idx.reduce((n, i) => n + linePressure[i], 0) / Math.max(1, idx.length),
    };
  });

  // rises, peaks and releases
  const reasons = (a: number, b: number, up: boolean): string[] => {
    const fa = sectionFeat(a);
    const fb = sectionFeat(b);
    const diffs = (Object.keys(FEAT_WEIGHT) as (keyof Feat)[]).map((k) => ({ k, d: (fb[k] - fa[k]) * FEAT_WEIGHT[k] })).filter((x) => (up ? x.d > 0.02 : x.d < -0.02));
    diffs.sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
    const out = diffs.slice(0, 3).map((x) => (up ? FEAT_UP : FEAT_DOWN)[x.k]);
    const kb = KIND_BIAS[secs[b].kind] - KIND_BIAS[secs[a].kind];
    if (up && kb > 0.05) out.push(`it moves into the ${KIND_NAME[secs[b].kind]}`);
    if (!up && kb < -0.05) out.push(`it drops into the ${KIND_NAME[secs[b].kind]}`);
    return out.length ? out : [up ? 'a slight lift across the lines' : 'a slight easing across the lines'];
  };
  const p = sections.map((s) => s.pressure);
  const moments: Moment[] = [];
  for (let i = 1; i < p.length; i++) {
    if (p[i] - p[i - 1] >= 0.12) moments.push({ kind: 'rise', section: i, why: reasons(i - 1, i, true) });
    if (p[i - 1] - p[i] >= 0.15) moments.push({ kind: 'release', section: i, why: reasons(i - 1, i, false) });
  }
  if (p.length) {
    const top = Math.max(...p);
    p.forEach((v, i) => {
      if (v === top && (i === 0 || v > p[i - 1]) && (i === p.length - 1 || v >= p[i + 1])) moments.push({ kind: 'peak', section: i, why: [`the most pressure in the song (${Math.round(v * 100)}%)`] });
    });
  }
  moments.sort((a, b) => a.section - b.section || (a.kind === 'peak' ? 1 : -1));

  // themes and keywords
  const tally = new Map<string, number>();
  for (const l of flat) for (const w of words(l.text)) if (w.length >= 3 && !FUNCTION_WORDS.has(w)) tally.set(w, (tally.get(w) ?? 0) + 1);
  const themes: ThemeHit[] = THEMES.map((th) => {
    const hits = [...tally].filter(([w]) => th.words.has(w) || th.words.has(stem(w))).map(([word, count]) => ({ word, count }));
    hits.sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
    return { id: th.id, name: th.name, words: hits, count: hits.reduce((n, h) => n + h.count, 0) };
  })
    .filter((t) => t.count >= 2)
    .sort((a, b) => b.count - a.count);
  const keywords = [...tally]
    .filter(([w]) => !PLAIN.has(w))
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, 12);

  const allWords = flat.flatMap((l) => words(l.text));
  const structure = {
    form: sections.map((s) => LETTER[s.kind]).join(' '),
    sectionCount: sections.length,
    lineCount: flat.length,
    words: allWords.length,
    uniqueWords: new Set(allWords).size,
    hook,
  };

  const notes: string[] = [];
  if (hook) notes.push(`The most repeated line comes back ${hook.count} times: “${hook.text}”.`);
  const repeats = sections.filter((s) => s.repeatOf !== null).length;
  if (repeats) notes.push(`${repeats} section${repeats === 1 ? ' repeats' : 's repeat'} word for word, so the song leans on return as much as on new lines.`);
  const peak = moments.find((m) => m.kind === 'peak');
  if (peak) notes.push(`Pressure peaks in ${sections[peak.section].label || KIND_NAME[sections[peak.section].kind]}.`);
  const rise = moments.find((m) => m.kind === 'rise');
  if (rise) notes.push(`It builds into ${sections[rise.section].label || KIND_NAME[sections[rise.section].kind]} through ${rise.why.join(', ')}.`);
  const rel = moments.find((m) => m.kind === 'release');
  if (rel) notes.push(`It lets go in ${sections[rel.section].label || KIND_NAME[sections[rel.section].kind]}: ${rel.why.join(', ')}.`);
  if (themes[0]) notes.push(`The strongest theme by the words used is ${themes[0].name.toLowerCase()} (${themes[0].words.slice(0, 4).map((w) => w.word).join(', ')}).`);
  if (allWords.length) notes.push(`${structure.uniqueWords} different words out of ${structure.words}: ${structure.uniqueWords / structure.words < 0.4 ? 'a small, repeated vocabulary' : structure.uniqueWords / structure.words > 0.65 ? 'a wide vocabulary with little repetition' : 'a middle mix of new and repeated words'}.`);

  return { sections, lines: flat.map((l, i) => ({ section: l.si, text: l.text, pressure: linePressure[i] })), structure, themes, keywords, moments, notes };
}

export interface ShelfComparison {
  songs: number;
  sharedThemes: { id: string; name: string; songs: number; words: string[] }[];
  /** how many songs peak in each kind of section */
  peakIn: Partial<Record<SectionKind, number>>;
  avgLinesPerSection: number;
  avgSyllables: number;
  forms: { form: string; songs: number }[];
  notes: string[];
}

export function compareStudies(list: StudyAnalysis[]): ShelfComparison {
  const songs = list.length;
  const byTheme = new Map<string, { id: string; name: string; songs: number; words: Map<string, number> }>();
  for (const a of list)
    for (const th of a.themes) {
      const e = byTheme.get(th.id) ?? { id: th.id, name: th.name, songs: 0, words: new Map() };
      e.songs++;
      for (const w of th.words) e.words.set(w.word, (e.words.get(w.word) ?? 0) + w.count);
      byTheme.set(th.id, e);
    }
  const sharedThemes = [...byTheme.values()]
    .filter((t) => t.songs >= 2)
    .sort((a, b) => b.songs - a.songs || a.name.localeCompare(b.name))
    .map((t) => ({ id: t.id, name: t.name, songs: t.songs, words: [...t.words].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([w]) => w) }));
  const peakIn: Partial<Record<SectionKind, number>> = {};
  for (const a of list) {
    const pk = a.moments.find((m) => m.kind === 'peak');
    if (pk) peakIn[a.sections[pk.section].kind] = (peakIn[a.sections[pk.section].kind] ?? 0) + 1;
  }
  const secs = list.flatMap((a) => a.sections);
  const avgLinesPerSection = secs.length ? secs.reduce((n, s) => n + s.lines.length, 0) / secs.length : 0;
  const avgSyllables = secs.length ? secs.reduce((n, s) => n + s.syllables, 0) / secs.length : 0;
  const formCount = new Map<string, number>();
  for (const a of list) if (a.structure.form) formCount.set(a.structure.form, (formCount.get(a.structure.form) ?? 0) + 1);
  const forms = [...formCount].map(([form, n]) => ({ form, songs: n })).sort((a, b) => b.songs - a.songs);

  const notes: string[] = [];
  for (const t of sharedThemes.slice(0, 3)) notes.push(`${t.name} comes up in ${t.songs} of ${songs} songs (${t.words.join(', ')}).`);
  const topPeak = (Object.entries(peakIn) as [SectionKind, number][]).sort((a, b) => b[1] - a[1])[0];
  if (topPeak) notes.push(`${topPeak[1]} of ${songs} songs put their most pressure in the ${KIND_NAME[topPeak[0]]}.`);
  if (secs.length) notes.push(`Sections run about ${Math.round(avgLinesPerSection)} lines, at about ${Math.round(avgSyllables)} syllables a line.`);
  const hooks = list.filter((a) => a.structure.hook && a.structure.hook.count >= 3).length;
  if (songs) notes.push(`${hooks} of ${songs} songs bring one line back three times or more.`);
  return { songs, sharedThemes, peakIn, avgLinesPerSection, avgSyllables, forms, notes };
}
