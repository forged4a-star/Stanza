/**
 * Time a song's lyrics to a recording of someone singing them.
 *
 * Speech recognition is no use here (it returns words without times, and
 * sung words confuse it), but the lyrics are already known. So this only has
 * to find where syllables start in the audio and line the known syllables up
 * with them, in order:
 *
 * 1. Loudness (10 ms frames) and pitch give voiced stretches.
 * 2. Candidate syllable starts: the start of each voiced stretch, dips in
 *    loudness inside a stretch (a consonant between vowels), and pitch jumps.
 * 3. Dynamic programming assigns the lyric's syllables to candidates in
 *    order, preferring strong candidates, line starts after silences, and
 *    leaving syllables unmatched only when the audio has nothing for them
 *    (a take that stops early).
 *
 * It is an approximation; the editor's timeline is where it gets corrected.
 */
import { resample } from '../dsp/fft';
import { pitchTrack } from '../dsp/pitch';
import { freqToMidi } from '../music/theory';
import type { VideoLine } from './lyrics';
import type { WordTiming } from './types';

export interface AlignResult {
  timings: WordTiming[];
  lines: { lineId: string; confidence: number; untimed: boolean }[];
  /** per word: loudness 0..1 (against the loudest moment), how long its last syllable is held, its median pitch (MIDI) */
  wordFeatures: { lineId: string; word: number; loudness: number; held: number; pitch: number | null }[];
}

const RATE = 16000;
const HOP = 160; // 10 ms
const FRAME_S = HOP / RATE;
/** a silence at least this long separates lines */
const GAP_S = 0.18;
/** silences shorter than this are just a consonant inside a phrase */
const BRIDGE_S = 0.04;

interface Candidate {
  /** seconds */
  t: number;
  /** 0..1 */
  strength: number;
  /** comes after a silence long enough to be between lines */
  afterGap: boolean;
  /** index of the voiced run it belongs to */
  run: number;
}

interface Run {
  start: number;
  end: number;
}

export function alignLyrics(lines: VideoLine[], samples: Float32Array, sampleRate: number): AlignResult {
  const x = sampleRate === RATE ? samples : resample(samples, sampleRate, RATE);
  const nFrames = Math.floor(x.length / HOP);

  // ---- loudness
  const rms = new Float32Array(nFrames);
  let peak = 0;
  for (let f = 0; f < nFrames; f++) {
    let e = 0;
    for (let i = f * HOP; i < (f + 1) * HOP; i++) e += x[i] * x[i];
    rms[f] = Math.sqrt(e / HOP);
    if (rms[f] > peak) peak = rms[f];
  }
  const empty = (): AlignResult => ({ timings: [], lines: lines.map((l) => ({ lineId: l.lineId, confidence: 0, untimed: true })), wordFeatures: [] });
  if (peak < 0.003) return empty();

  // ---- voiced runs (loudness gate, short dips bridged)
  const gate = Math.max(0.003, peak * 0.08);
  const voiced = Array.from(rms, (v) => v >= gate);
  const runs: Run[] = [];
  for (let f = 0; f < nFrames; ) {
    if (!voiced[f]) {
      f++;
      continue;
    }
    let g = f;
    while (g < nFrames && voiced[g]) g++;
    const last = runs[runs.length - 1];
    if (last && (f - last.end) * FRAME_S < BRIDGE_S) last.end = g;
    else runs.push({ start: f, end: g });
    f = g;
  }
  // drop clicks
  const realRuns = runs.filter((r) => (r.end - r.start) * FRAME_S >= 0.05);
  if (!realRuns.length) return empty();

  // ---- pitch, one value per 10 ms frame
  const track = pitchTrack(x, RATE, { frame: 1024, hop: HOP, minHz: 70, maxHz: 1000 });
  const midi = new Float32Array(nFrames).fill(NaN);
  for (let i = 0; i < track.length && i < nFrames; i++) if (track[i].freq > 0) midi[i + 3] = freqToMidi(track[i].freq); // frame centre is ~3 hops in

  // ---- candidates
  const cands: Candidate[] = [];
  realRuns.forEach((r, ri) => {
    const silence = ri === 0 ? Infinity : (r.start - realRuns[ri - 1].end) * FRAME_S;
    cands.push({ t: r.start * FRAME_S, strength: 1, afterGap: silence >= GAP_S, run: ri });
    for (let f = r.start + 3; f < r.end - 2; f++) {
      // a dip in loudness: lower than both sides, and clearly below what follows
      const lo = rms[f];
      if (!(lo <= rms[f - 1] && lo < rms[f + 1])) continue;
      let after = 0;
      for (let k = f + 1; k <= Math.min(r.end - 1, f + 6); k++) after = Math.max(after, rms[k]);
      let before = 0;
      for (let k = Math.max(r.start, f - 6); k < f; k++) before = Math.max(before, rms[k]);
      const depth = 1 - lo / Math.max(1e-9, Math.min(after, before));
      if (depth < 0.25) continue;
      cands.push({ t: (f + 1) * FRAME_S, strength: Math.min(1, 0.3 + depth), afterGap: false, run: ri });
    }
    // pitch jumps on a held vowel (a new syllable with no consonant)
    for (let f = r.start + 6; f < r.end - 3; f++) {
      const a = midi[f - 3];
      const b = midi[f];
      const c = midi[f + 3];
      if (Number.isNaN(a) || Number.isNaN(b) || Number.isNaN(c)) continue;
      const jump = Math.abs(b - a);
      if (jump > 1.5 && Math.abs(c - b) < 0.75) cands.push({ t: f * FRAME_S, strength: Math.min(1, jump / 4) * 0.8, afterGap: false, run: ri });
    }
  });
  cands.sort((p, q) => p.t - q.t);
  // merge candidates closer than 60 ms: keep the stronger, at the earlier time
  const merged: Candidate[] = [];
  for (const c of cands) {
    const last = merged[merged.length - 1];
    if (last && c.t - last.t < 0.06 && c.run === last.run) {
      if (c.strength > last.strength) merged[merged.length - 1] = { ...c, t: last.t, afterGap: last.afterGap || c.afterGap };
    } else merged.push(c);
  }

  // ---- the lyric's syllables
  interface Syl {
    line: number;
    word: number;
    first: boolean;
  }
  const syls: Syl[] = [];
  lines.forEach((l, li) => l.words.forEach((w, wi) => {
    for (let k = 0; k < w.syllables; k++) syls.push({ line: li, word: wi, first: wi === 0 && k === 0 });
  }));
  const N = syls.length;
  const M = merged.length;

  // ---- dynamic programming: dp[i][j] = best cost for the first i syllables over the first j candidates
  const SKIP_CAND = 0.3;
  const UNMATCHED = 2.0;
  const INF = 1e18;
  const W = M + 1;
  const dp = new Float64Array((N + 1) * W).fill(INF);
  const from = new Uint8Array((N + 1) * W); // 1 match, 2 skip candidate, 3 unmatched syllable
  dp[0] = 0;
  const matchCost = (i: number, j: number) => {
    const c = merged[j];
    let cost = 1 - c.strength;
    if (syls[i].first) cost += c.afterGap ? -0.5 : 0.15;
    else if (c.afterGap) cost += 0.3;
    const next = merged[j + 1];
    if (next && next.t - c.t < 0.06) cost += 0.5;
    return cost;
  };
  for (let i = 0; i <= N; i++) {
    for (let j = 0; j <= M; j++) {
      const here = i * W + j;
      if (i === 0 && j === 0) continue;
      let best = INF;
      let how = 0;
      if (i > 0 && j > 0) {
        const v = dp[(i - 1) * W + (j - 1)] + matchCost(i - 1, j - 1);
        if (v < best) (best = v), (how = 1);
      }
      if (j > 0) {
        const v = dp[i * W + (j - 1)] + SKIP_CAND;
        if (v < best) (best = v), (how = 2);
      }
      if (i > 0) {
        // leaving an early syllable unmatched costs a hair more than a late one, so a take that stops early is read as stopping early
        const v = dp[(i - 1) * W + j] + UNMATCHED + 0.001 * (N - i);
        if (v < best) (best = v), (how = 3);
      }
      dp[here] = best;
      from[here] = how;
    }
  }
  const match = new Int32Array(N).fill(-1);
  for (let i = N, j = M; i > 0 || j > 0; ) {
    const how = from[i * W + j];
    if (how === 1) {
      match[i - 1] = j - 1;
      i--;
      j--;
    } else if (how === 2) j--;
    else i--;
  }

  // ---- lines: confidence, and untimed when less than half of it was heard
  const lineResults = lines.map((l, li) => {
    const idx = syls.map((s, k) => (s.line === li ? k : -1)).filter((k) => k >= 0);
    const hit = idx.filter((k) => match[k] >= 0);
    const frac = idx.length ? hit.length / idx.length : 0;
    const mean = hit.length ? hit.reduce((s, k) => s + merged[match[k]].strength, 0) / hit.length : 0;
    return { lineId: l.lineId, confidence: mean * frac, untimed: frac < 0.5 || !lines[li].words.length || match[idx[0]] < 0 };
  });

  // ---- word times
  const runEnd = (t: number) => {
    const f = Math.round(t / FRAME_S);
    const r = realRuns.find((x) => f >= x.start && f < x.end) ?? realRuns.reduce((a, b) => (Math.abs(b.start - f) < Math.abs(a.start - f) ? b : a));
    return r.end * FRAME_S;
  };
  const timings: WordTiming[] = [];
  const features: AlignResult['wordFeatures'] = [];
  lines.forEach((l, li) => {
    if (lineResults[li].untimed) return;
    const wordSyls = l.words.map((_, wi) => syls.map((s, k) => (s.line === li && s.word === wi ? k : -1)).filter((k) => k >= 0));
    // each word starts at its first heard syllable; a word with none heard sits after the previous word
    const starts: number[] = [];
    wordSyls.forEach((ks, wi) => {
      const heard = ks.find((k) => match[k] >= 0);
      if (heard !== undefined) starts.push(merged[match[heard]].t);
      else starts.push(wi > 0 ? starts[wi - 1] + 0.12 : 0);
    });
    for (let wi = 1; wi < starts.length; wi++) if (starts[wi] <= starts[wi - 1]) starts[wi] = starts[wi - 1] + 0.05;
    starts.forEach((start, wi) => {
      const lastInLine = wi === starts.length - 1;
      const stretchEnd = runEnd(start);
      let end = lastInLine ? stretchEnd : Math.min(starts[wi + 1], Math.max(stretchEnd, start + 0.08));
      if (!lastInLine) end = Math.min(end, starts[wi + 1]);
      // the next line may start inside the same stretch (no gap); never run into it
      const nextLineFirst = lineResults.slice(li + 1).findIndex((r) => !r.untimed);
      if (lastInLine && nextLineFirst >= 0) {
        const nl = li + 1 + nextLineFirst;
        const k = syls.findIndex((s, idx) => s.line === nl && match[idx] >= 0);
        if (k >= 0) end = Math.min(end, merged[match[k]].t);
      }
      end = Math.max(end, start + 0.05);
      timings.push({ lineId: l.lineId, word: wi, start: round(start), end: round(end) });

      // features: loudness and pitch over the word, and how long its last syllable lasts
      const f0 = Math.floor(start / FRAME_S);
      const f1 = Math.max(f0 + 1, Math.floor(end / FRAME_S));
      let e = 0;
      const ps: number[] = [];
      for (let f = f0; f < f1 && f < nFrames; f++) {
        e += rms[f];
        if (!Number.isNaN(midi[f])) ps.push(midi[f]);
      }
      const ks = wordSyls[wi];
      const lastHeard = [...ks].reverse().find((k) => match[k] >= 0);
      const lastStart = lastHeard !== undefined ? merged[match[lastHeard]].t : start;
      ps.sort((a, b) => a - b);
      features.push({ lineId: l.lineId, word: wi, loudness: e / (f1 - f0) / peak, held: round(end - lastStart), pitch: ps.length ? ps[ps.length >> 1] : null });
    });
  });

  return { timings, lines: lineResults.map((r) => ({ ...r, confidence: round(r.confidence) })), wordFeatures: features };
}

const round = (v: number) => Math.round(v * 1000) / 1000;
