/** The words a video shows: the lines of the chosen sections, and keeping timings in step when the lyrics change. */
import type { SongDoc } from '../model';
import { analyzeLine } from '../phonetics/line';
import type { LineState, VideoProject } from './types';

export interface VideoLine {
  lineId: string;
  sectionId: string;
  text: string;
  words: { text: string; syllables: number }[];
}

/** Non-empty lines of the given sections, in song order (not the order the ids were given). */
export function videoLines(doc: SongDoc, sectionIds: string[]): VideoLine[] {
  const want = new Set(sectionIds);
  const out: VideoLine[] = [];
  for (const s of doc.sections) {
    if (!want.has(s.id)) continue;
    for (const l of s.lines) {
      if (!l.text.trim()) continue;
      const info = analyzeLine(l.text);
      out.push({ lineId: l.id, sectionId: s.id, text: l.text, words: info.words.map((w) => ({ text: w.text, syllables: Math.max(1, w.sylCount) })) });
    }
  }
  return out;
}

/** True when the ids are one unbroken run of sections. */
export function consecutive(doc: SongDoc, sectionIds: string[]): boolean {
  if (!sectionIds.length) return false;
  const idx = sectionIds.map((id) => doc.sections.findIndex((s) => s.id === id)).filter((i) => i >= 0).sort((a, b) => a - b);
  if (idx.length !== sectionIds.length) return false;
  return idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
}

/** Words of a line for comparing versions: case and punctuation do not count. */
const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');

/**
 * Bring a project in step with the song's current lines: unchanged lines keep
 * their timings; edited and new lines are marked untimed; removed lines go.
 * Line-level choices (entrance, intensity) survive an edit; word-level ones do not.
 */
export function reconcile(p: VideoProject, lines: VideoLine[]): VideoProject {
  const before = new Map(p.lines.map((l) => [l.lineId, l]));
  const keep = new Set<string>();
  const next: LineState[] = lines.map((l) => {
    const old = before.get(l.lineId);
    if (old && wordsOf(old.text) === wordsOf(l.text)) {
      keep.add(l.lineId);
      return old.untimed ? old : { ...old };
    }
    const { entrance, intensity } = old ?? {};
    return { lineId: l.lineId, text: l.text, untimed: true, ...(entrance ? { entrance } : {}), ...(intensity !== undefined ? { intensity } : {}) };
  });
  return {
    ...p,
    lines: next,
    timings: p.timings.filter((t) => keep.has(t.lineId)),
    words: p.words.filter((w) => keep.has(w.lineId)),
  };
}
