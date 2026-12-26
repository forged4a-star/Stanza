/** The tape beside the words: which bit of which take belongs to a line. No React, no database. */
import type { Recording, SongDoc } from '../model';

/** A stretch of a take, in milliseconds. */
export interface Span {
  from: number;
  to: number;
}
export interface Clip extends Span {
  recordingId: string;
}
/** What is stored per line. An empty recordingId means the writer took the tape off this line. */
export type Clips = Record<string, Clip>;

/** levels kept per second of a take */
export const PER_SEC = 10;
/** the shortest stretch worth its own line */
const SHORT = 700;

/** Loudness readings (0..1, evenly spread over the take) as small whole numbers. */
export function packLevels(raw: number[], durationMs: number): number[] {
  const n = Math.min(raw.length, Math.max(1, Math.round((durationMs / 1000) * PER_SEC)));
  return Array.from({ length: raw.length ? n : 0 }, (_, i) => {
    const part = raw.slice(Math.floor((i * raw.length) / n), Math.max(Math.floor((i * raw.length) / n) + 1, Math.floor(((i + 1) * raw.length) / n)));
    return Math.round(Math.max(0, Math.min(1, Math.max(...part))) * 100);
  });
}

/** The same readings, worked out from the sound itself (for takes made before they were kept). */
export function levelsOf(samples: Float32Array, sampleRate: number): number[] {
  const step = Math.max(1, Math.floor(sampleRate / PER_SEC));
  const out: number[] = [];
  for (let i = 0; i < samples.length; i += step) {
    const end = Math.min(samples.length, i + step);
    let sum = 0;
    for (let k = i; k < end; k++) sum += samples[k] * samples[k];
    const db = 20 * Math.log10(Math.sqrt(sum / (end - i)) + 1e-8);
    out.push(Math.round(Math.max(0, Math.min(1, (db + 55) / 55)) * 100));
  }
  return out;
}

/**
 * The sung phrases in a take: loud stretches with a breath between them.
 * If the sound never really drops (a guitar ringing on), it is one stretch.
 */
export function phrases(levels: number[], durationMs: number): Span[] {
  const whole = [{ from: 0, to: durationMs }];
  if (levels.length < 5) return whole;
  const ms = durationMs / levels.length;
  const sorted = [...levels].sort((a, b) => a - b);
  const low = sorted[Math.floor(sorted.length * 0.08)];
  const high = sorted[Math.floor(sorted.length * 0.9)];
  if (high - low < 20) return whole;
  const line = low + (high - low) * 0.4;
  const runs: [number, number][] = [];
  levels.forEach((v, i) => {
    if (v < line) return;
    const last = runs[runs.length - 1];
    if (last && (i - last[1]) * ms <= 450) last[1] = i + 1;
    else runs.push([i, i + 1]);
  });
  const long = runs.filter(([a, b]) => (b - a) * ms >= SHORT);
  if (!long.length) return whole;
  return long.map(([a, b], i) => ({
    from: Math.round(Math.max(i ? long[i - 1][1] * ms : 0, a * ms - 200)),
    to: Math.round(Math.min(i < long.length - 1 ? long[i + 1][0] * ms : durationMs, b * ms + 250)),
  }));
}

const whole = (r: Recording): Clip => ({ recordingId: r.id, from: 0, to: r.durationMs });

/**
 * The tape each line shows: what was laid there, else its own newest take,
 * else (on a part's first line, if nothing in the part has tape) the part's
 * newest take. So takes made before there was a tape show up too.
 */
export function tapeOf(doc: SongDoc, recordings: Recording[], stored: Clips): Clips {
  const known = new Set(recordings.map((r) => r.id));
  const newest = [...recordings].sort((a, b) => b.createdAt - a.createdAt);
  const out: Clips = {};
  for (const s of doc.sections) {
    let any = false;
    for (const l of s.lines) {
      const c = stored[l.id];
      if (c && !c.recordingId) {
        any = true;
        continue;
      }
      const own = newest.find((r) => r.lineId === l.id);
      const clip = c && known.has(c.recordingId) ? c : own ? whole(own) : null;
      if (clip) {
        out[l.id] = clip;
        any = true;
      }
    }
    const part = any ? null : newest.find((r) => r.sectionId === s.id && !r.lineId);
    if (part && s.lines[0]) out[s.lines[0].id] = whole(part);
  }
  return out;
}

/** Cut a stretch in two, if both halves are long enough to be something. */
export function splitClip(c: Clip, at: number): [Clip, Clip] | null {
  if (at - c.from < 400 || c.to - at < 400) return null;
  return [{ ...c, to: Math.round(at) }, { ...c, from: Math.round(at) }];
}

/** Two neighbouring stretches of the same take as one; null if they are not neighbours. */
export function joinClips(a: Clip | undefined, b: Clip | undefined): Clip | null {
  if (!a || !b || !a.recordingId || a.recordingId !== b.recordingId || b.from < a.from || b.from - a.to > 3000) return null;
  return { ...a, to: Math.max(a.to, b.to) };
}

/** A piece to play through without a stop, and the lines it passes. */
export interface Run extends Clip {
  lines: ({ lineId: string } & Span)[];
}

/** The whole page in order. Neighbouring stretches of one take play straight through. */
export function runsOf(order: string[], tape: Clips): Run[] {
  const runs: Run[] = [];
  for (const lineId of order) {
    const c = tape[lineId];
    if (!c) continue;
    const last = runs[runs.length - 1];
    if (last && last.recordingId === c.recordingId && c.from >= last.to - 500 && c.from - last.to <= 1500) {
      last.to = Math.max(last.to, c.to);
      last.lines.push({ lineId, from: c.from, to: c.to });
    } else runs.push({ ...c, lines: [{ lineId, from: c.from, to: c.to }] });
  }
  return runs;
}

/** The line being heard at a moment of a run. */
export function lineAtMs(run: Run, ms: number): string {
  let at = run.lines[0].lineId;
  for (const l of run.lines) if (ms >= l.from) at = l.lineId;
  return at;
}

/** Loudness to width: small changes in loudness should be easy to see. */
export const swell = (v: number, loudest: number) => (loudest > 0 ? Math.pow(Math.min(1, v / loudest), 3) : 0);

/** `n` bars for a stretch, 0..1 each, against the loudest moment of the take. */
export function barsOf(levels: number[] | undefined, durationMs: number, c: Span, n: number): number[] {
  if (!levels?.length || !durationMs) return Array.from({ length: n }, () => 0.2);
  const loudest = Math.max(...levels);
  const at = (ms: number) => (ms / durationMs) * levels.length;
  const a = at(c.from);
  const w = Math.max(0.001, at(c.to) - a) / n;
  return Array.from({ length: n }, (_, i) => {
    const i0 = Math.min(levels.length - 1, Math.floor(a + i * w));
    const part = levels.slice(i0, Math.max(i0 + 1, Math.ceil(a + (i + 1) * w)));
    return swell(Math.max(...part), loudest);
  });
}

/**
 * Enter was pressed at the end of a line: which one, or -1 for any other edit.
 * Among empty lines the text alone cannot tell, so `caret` (the line the caret was on) decides.
 */
export function enterAt(before: string[], after: string, caret = -1): number {
  const madeAfter = (i: number) => [...before.slice(0, i + 1), '', ...before.slice(i + 1)].join('\n') === after;
  if (caret >= 0 && madeAfter(caret)) return caret;
  return before.findIndex((_, i) => madeAfter(i));
}
