/**
 * The automatic first draft: intensity from how loud and high each line is
 * sung, and at most one accent per line on a held or stand-out word. The
 * writer only changes what they dislike; their own choices are kept.
 */
import type { AlignResult } from './align';
import { bandOf } from './intensity';
import type { VideoProject, WordState } from './types';

type Features = AlignResult['wordFeatures'];

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function scale(values: (number | null)[]): number[] {
  const present = values.filter((v): v is number => v !== null);
  if (present.length < 2) return values.map(() => 0.5);
  const lo = Math.min(...present);
  const hi = Math.max(...present);
  return values.map((v) => (v === null || hi === lo ? 0.5 : (v - lo) / (hi - lo)));
}

/** 15..95 per line: loudness (65%) and pitch height (35%), each scaled across the lines given. */
export function draftIntensity(features: Features, lineIds: string[]): Record<string, number> {
  const loud = lineIds.map((id) => {
    const f = features.filter((x) => x.lineId === id);
    return f.length ? mean(f.map((x) => x.loudness)) : null;
  });
  const pitch = lineIds.map((id) => {
    const ps = features.filter((x) => x.lineId === id && x.pitch !== null).map((x) => x.pitch as number);
    return ps.length ? mean(ps) : null;
  });
  const L = scale(loud);
  const P = scale(pitch);
  return Object.fromEntries(lineIds.map((id, i) => [id, Math.round(15 + 80 * (0.65 * L[i] + 0.35 * P[i]))]));
}

/** At most one accent per line: a word held 0.6 s or more (grow), or one clearly louder than its line (flash in hot lines, grow otherwise). */
export function draftAccents(features: Features, lineIntensity: Record<string, number> = {}): WordState[] {
  const out: WordState[] = [];
  const ids = [...new Set(features.map((f) => f.lineId))];
  for (const id of ids) {
    const words = features.filter((f) => f.lineId === id);
    const avg = mean(words.map((w) => w.loudness));
    const held = words.filter((w) => w.held >= 0.6).sort((a, b) => b.held - a.held)[0];
    if (held) {
      out.push({ lineId: id, word: held.word, accent: 'grow' });
      continue;
    }
    const loud = words.filter((w) => w.loudness >= avg + 0.25).sort((a, b) => b.loudness - a.loudness)[0];
    if (loud) out.push({ lineId: id, word: loud.word, accent: bandOf(lineIntensity[id] ?? 40) === 'max' ? 'flash' : 'grow' });
  }
  return out;
}

/**
 * Put a timing result into the project: timings, confidence and untimed for
 * the lines in the result, plus the draft. With keepEdits, any intensity or
 * accent the writer already set stays as it is.
 */
export function applyDraft(p: VideoProject, a: AlignResult, opts: { keepEdits: boolean }): VideoProject {
  const ids = a.lines.map((l) => l.lineId);
  const touched = new Set(ids);
  const intensity = draftIntensity(a.wordFeatures, ids);
  const lines = p.lines.map((l) => {
    const r = a.lines.find((x) => x.lineId === l.lineId);
    if (!r) return l;
    const keep = opts.keepEdits && l.intensity !== undefined;
    return { ...l, confidence: r.confidence, untimed: r.untimed || undefined, intensity: keep ? l.intensity : intensity[l.lineId] };
  });
  const lineIntensity = Object.fromEntries(lines.map((l) => [l.lineId, l.intensity ?? 40]));
  const drafted = draftAccents(a.wordFeatures, lineIntensity);
  let words: WordState[];
  if (opts.keepEdits) {
    // keep everything the writer set; add a drafted accent only to lines where they set none
    const writerLines = new Set(p.words.filter((w) => w.accent).map((w) => w.lineId));
    words = [...p.words, ...drafted.filter((d) => !writerLines.has(d.lineId) && !p.words.some((w) => w.lineId === d.lineId && w.word === d.word))];
  } else {
    words = [...p.words.filter((w) => !touched.has(w.lineId)), ...drafted];
  }
  const timings = [...p.timings.filter((t) => !touched.has(t.lineId)), ...a.timings];
  return { ...p, lines, words, timings };
}
