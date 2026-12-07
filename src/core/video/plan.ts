/**
 * The render plan: the whole video worked out frame by frame (30 a second).
 * It is the only source of truth — the preview, the PC export and the phone
 * export just draw what it says, so they cannot disagree about timing.
 */
import { planCuts, type Cut } from './cuts';
import { bandOf, effectsFor, intensityOf } from './intensity';
import type { VideoLine } from './lyrics';
import { LOOKS, wordState, type WordDraw } from './looks';
import { FPS, HEIGHT, MAX_SECONDS, WIDTH, type Background, type ClipRef, type LookId, type SoundRef, type VideoProject, type WordTiming } from './types';

export interface FramePlan {
  clip: {
    index: number;
    sourceTime: number;
    zoom: number;
    tx: number;
    ty: number;
    rot: number;
    /** the previous clip still showing through a crossfade */
    fadeFrom?: { index: number; sourceTime: number; amount: number };
  } | null;
  words: WordDraw[];
  /** 0..1 white over everything */
  flash: number;
}

export interface RenderPlan {
  width: number;
  height: number;
  fps: number;
  frames: FramePlan[];
  /** seconds */
  duration: number;
  background: Background;
  /** colour behind everything ('transparent' for the transparent overlay) */
  solid: string;
  lines: { lineId: string; words: string[]; look: LookId }[];
  clips: ClipRef[];
  /** the clip cuts the frames were made from (the phone exporter assembles clips from these) */
  cuts: Cut[];
  sound: SoundRef | null;
}

export type PlanError = { error: 'too-long' | 'no-sound' | 'nothing-timed' };

const SOLID: Record<Exclude<Background, 'clips'>, string> = { green: '#00FF00', black: '#000000', transparent: 'transparent' };
const NO_CLIPS = '#111111';
const PUNCH = 0.06;
const PUNCH_S = 0.2;
const FLASH = 0.9;
const FLASH_S = 0.15;
const PHOTO_ZOOM = 0.08;

export function buildPlan(p: VideoProject, lines: VideoLine[]): RenderPlan | PlanError {
  if (!p.sound) return { error: 'no-sound' };
  const duration = Math.round((p.sound.end - p.sound.start) * 1000) / 1000;
  if (duration > MAX_SECONDS) return { error: 'too-long' };
  const untimed = new Set(p.lines.filter((l) => l.untimed).map((l) => l.lineId));
  const byLine = new Map<string, WordTiming[]>();
  for (const t of p.timings) {
    if (untimed.has(t.lineId)) continue;
    if (!byLine.has(t.lineId)) byLine.set(t.lineId, []);
    byLine.get(t.lineId)!.push(t);
  }
  const shown = lines.filter((l) => byLine.has(l.lineId));
  if (!shown.length || duration <= 0) return { error: 'nothing-timed' };

  const lookAt = (t: number): LookId => {
    let look = p.look;
    for (const s of [...p.shifts].sort((a, b) => a.at - b.at)) if (s.at <= t + 1e-9) look = s.look;
    return look;
  };
  const planLines = shown.map((l) => {
    const ts = byLine.get(l.lineId)!.sort((a, b) => a.word - b.word);
    const start = Math.min(...ts.map((t) => t.start));
    const end = Math.max(...ts.map((t) => t.end));
    return { line: l, ts, start, end, look: lookAt(start) };
  });

  const timings = planLines.flatMap((l) => l.ts);
  const solid = p.background === 'clips' ? (p.clips.some((c) => !c.missing) ? '#000000' : NO_CLIPS) : SOLID[p.background];
  const cuts: Cut[] = p.background === 'clips' ? planCuts(p, duration, timings) : [];

  // accented words: what each one does to the screen
  const hits = timings
    .map((t) => {
      const ws = p.words.find((w) => w.lineId === t.lineId && w.word === t.word);
      const fx = effectsFor(intensityOf(p, t.lineId, t.word));
      return { t, accent: ws?.accent, fx };
    })
    .filter((h) => h.accent);

  const frames: FramePlan[] = [];
  const n = Math.round(duration * FPS);
  let cutIdx = 0;
  for (let f = 0; f < n; f++) {
    const t = f / FPS;

    // ---- words
    const words: WordDraw[] = [];
    planLines.forEach((pl, li) => {
      const look = LOOKS[pl.look];
      const state = p.lines.find((x) => x.lineId === pl.line.lineId);
      const entrance = state?.entrance ?? look.entrance;
      const alone = pl.ts.find((w) => t >= w.start && t <= w.end && p.words.some((x) => x.lineId === w.lineId && x.word === w.word && x.accent === 'alone'));
      for (const w of pl.ts) {
        const ws = p.words.find((x) => x.lineId === w.lineId && x.word === w.word);
        const s = wordState({
          t,
          start: w.start,
          end: w.end,
          lineStart: pl.start,
          lineEnd: pl.end,
          entrance,
          accent: ws?.accent,
          fx: effectsFor(intensityOf(p, w.lineId, w.word)),
          look,
          wordIndex: w.word,
          dimmed: !!alone && alone.word !== w.word,
        });
        if (s) words.push({ line: li, word: w.word, ...s });
      }
    });

    // ---- flash, punch and shake from accented words
    let flash = 0;
    let punch = 0;
    let shake = 0;
    for (const h of hits) {
      const since = t - h.t.start;
      if (h.fx.flash && since >= 0 && since < FLASH_S) flash = Math.max(flash, FLASH * (1 - since / FLASH_S));
      if (h.fx.punch && since >= 0 && since < PUNCH_S) punch = Math.max(punch, PUNCH * (1 - since / PUNCH_S));
      if (h.fx.shake && t >= h.t.start && t <= h.t.end) shake = Math.max(shake, h.fx.shake);
    }

    // ---- clip
    let clip: FramePlan['clip'] = null;
    if (cuts.length) {
      while (cutIdx + 1 < cuts.length && cuts[cutIdx].end <= t + 1e-9) cutIdx++;
      const c = cuts[cutIdx];
      const len = c.end - c.start;
      const into = t - c.start;
      let zoom = 1 + (c.photoZoom ? PHOTO_ZOOM * Math.min(1, into / Math.max(len, 1e-6)) : 0) + punch;
      zoom = Math.round(zoom * 1e4) / 1e4;
      const phase = (p.seed % 1000) / 1000;
      const tx = shake ? shake * Math.sin(2 * Math.PI * (25 * t + phase)) : 0;
      const ty = shake ? shake * Math.cos(2 * Math.PI * (25 * 1.3 * t + phase * 2)) : 0;
      clip = { index: c.clip, sourceTime: c.sourceStart + into, zoom, tx, ty, rot: 0 };
      // gentle crossfade in quiet stretches
      const prev = cuts[cutIdx - 1];
      if (prev) {
        const line = planLines.filter((pl) => pl.start <= c.start + 1e-9).pop() ?? planLines[0];
        const fade = effectsFor(intensityOf(p, line.line.lineId)).crossfade;
        if (fade > 0 && bandOf(intensityOf(p, line.line.lineId)) === 'low' && into < fade) {
          clip.fadeFrom = { index: prev.clip, sourceTime: prev.sourceStart + (t - prev.start), amount: 1 - into / fade };
        }
      }
    }
    frames.push({ clip, words, flash });
  }

  return {
    width: WIDTH,
    height: HEIGHT,
    fps: FPS,
    frames,
    duration,
    background: p.background,
    solid,
    lines: planLines.map((pl) => ({ lineId: pl.line.lineId, words: pl.line.words.map((w) => w.text), look: pl.look })),
    clips: p.clips,
    cuts,
    sound: p.sound,
  };
}

/** Compact JSON for the native exporter: numbers rounded to 3 decimals. */
export function planForNative(plan: RenderPlan): string {
  return JSON.stringify(plan, (_k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v));
}
