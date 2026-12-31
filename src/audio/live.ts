/**
 * Sound for things you play yourself: piano keys, macros, the loop grid, and
 * the short phrases lessons and exercises play.
 *
 * The song player (engine.ts) mixes seconds ahead through deep buffers, which
 * never crackles but answers a tap late. Here a note must sound the moment a
 * key goes down, so this has its own low-latency output, one source per note,
 * and a firm limit on how many sound at once.
 */
import { AudioContext, type AudioBuffer, type AudioBufferSourceNode, type GainNode } from 'react-native-audio-api';
import { renderBass } from '../core/band/bass';
import { renderDrum } from '../core/band/drums';
import { softClipCurve } from '../core/audio/softclip';
import { evenOut, soundKey } from '../core/audio/samples';
import { isSteady, renderClick, renderNote, steadyLoop, type Instrument } from '../core/audio/synth';
import type { DrumName, Phrase, PhraseEvent } from '../core/studio/phrase';
import { getVolume, stopTransport } from './engine';

const MAX_VOICES = 32;
/** how long a struck note rings if the key stays down */
const RING = 3.2;
/** note sounds kept (about 40 MB at the most) */
const MAX_SOUNDS = 64;
const RELEASE: Record<Instrument | 'bass', number> = { piano: 0.16, epiano: 0.14, acoustic: 0.12, electric: 0.12, organ: 0.05, strings: 0.35, pad: 0.4, bass: 0.08 };
const ATTACK: Partial<Record<Instrument | 'bass', number>> = { organ: 0.012, strings: 0.13, pad: 0.2 };
export type LiveSound = Instrument | 'bass';

interface Voice {
  id: string;
  src: AudioBufferSourceNode;
  gain: GainNode;
  start: number;
  level: number;
  release: number;
  /** when it will be silent; Infinity while a key is held */
  end: number;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let instrument: Instrument = 'piano';
let voices: Voice[] = [];
let serial = 0;
const sounds = new Map<string, AudioBuffer>();

function context(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    master = ctx.createGain();
    const limiter = ctx.createWaveShaper();
    limiter.curve = softClipCurve();
    master.connect(limiter);
    limiter.connect(ctx.destination);
  }
  master!.gain.value = getVolume() * 1.4;
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
/** Call from a press: a browser only lets sound start from one, and a recording may still be loading. */
export const wake = () => void context();
/** the clock `noteAt` and `drumAt` count in */
export const liveNow = () => context().currentTime;
export const liveInstrument = () => instrument;
export const setLiveInstrument = (i: Instrument) => {
  instrument = i;
};

const safe = (fn: () => void) => {
  try {
    fn();
  } catch {
    // already finished or released
  }
};

function level(x: Float32Array, peak: number): Float32Array {
  let m = 1e-9;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  return x;
}

function buffer(key: string, make: (sr: number) => Float32Array): AudioBuffer {
  let b = sounds.get(key);
  if (b) {
    // most recently used last, so the ones in use are kept
    sounds.delete(key);
  } else {
    const c = context();
    const data = make(c.sampleRate);
    b = c.createBuffer(1, data.length, c.sampleRate);
    b.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
    if (sounds.size >= MAX_SOUNDS) sounds.delete(sounds.keys().next().value!);
  }
  sounds.set(key, b);
  return b;
}
const noteSound = (as: LiveSound, midi: number) =>
  buffer(`${soundKey(as)}:${midi}`, (sr) => evenOut(as, as === 'bass' ? renderBass(midi, sr).slice() : isSteady(as) ? steadyLoop(as, midi, sr) : renderNote(as, midi, RING, sr), as === 'organ' ? 0.6 : 0.9));

/** Render these notes now, so the first touch isn't late. */
export function warm(midis: number[], as: LiveSound = instrument) {
  const todo = [...midis];
  const next = () => {
    const m = todo.shift();
    if (m === undefined) return;
    noteSound(as, m);
    setTimeout(next, 0);
  };
  next();
}

function reap(t: number) {
  voices = voices.filter((v) => {
    if (v.end > t) return true;
    safe(() => v.src.disconnect());
    safe(() => v.gain.disconnect());
    return false;
  });
}

function strike(id: string, buf: AudioBuffer, when: number, lvl: number, attack: number, release: number, loop: boolean, ring: number): Voice {
  const c = context();
  reap(c.currentTime);
  while (voices.length >= MAX_VOICES) drop(voices[0], c.currentTime);
  const start = Math.max(when, c.currentTime);
  const gain = c.createGain();
  if (attack) {
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(lvl, start + attack);
  } else gain.gain.setValueAtTime(lvl, start);
  gain.connect(master!);
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = loop;
  src.connect(gain);
  src.start(start);
  const v: Voice = { id, src, gain, start, level: lvl, release, end: loop ? Infinity : start + ring };
  voices.push(v);
  return v;
}

/** Fade a voice out from `at`. */
function release(v: Voice, at: number, fade = v.release) {
  const t = Math.max(at, ctx!.currentTime, v.start);
  if (v.end <= t) return;
  safe(() => {
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setValueAtTime(v.level, t);
    v.gain.gain.linearRampToValueAtTime(0, t + fade);
    v.src.stop(t + fade + 0.01);
  });
  v.end = t + fade + 0.01;
}
/** Cut a voice short and forget it. */
function drop(v: Voice, t: number) {
  release(v, t, 0.02);
  voices = voices.filter((x) => x !== v);
}

function sound(id: string, midi: number, when: number, vel: number, as: LiveSound): Voice {
  return strike(id, noteSound(as, midi), when, vel * vel * 0.62, ATTACK[as] ?? 0, RELEASE[as], as !== 'bass' && isSteady(as), RING);
}

/** A key goes down. `id` is the finger or key; pressing it again replaces its note. */
export function noteOn(id: string, midi: number, { vel = 0.8, inst = instrument, at = 0 }: { vel?: number; inst?: Instrument; at?: number } = {}) {
  if (midi < 21 || midi > 108) return;
  noteOff(id);
  sound(id, midi, at, vel, inst);
}

/** The key comes up. */
export function noteOff(id: string) {
  if (!ctx) return;
  for (const v of voices)
    if (v.id === id) {
      release(v, ctx.currentTime);
      v.id = '';
    }
}

/** Everything stops: leaving the screen, the app going to the background, a call coming in. */
export function allOff() {
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const v of [...voices]) drop(v, t);
}

export const liveVoices = () => voices.length;

/** Bends, slides and vibrato, on the note's own playing speed. It always settles on the exact pitch. */
function shape(v: Voice, dur: number, how: Pick<PhraseEvent, 'from' | 'over' | 'vib'>) {
  const rate = v.src.playbackRate;
  const at = (semis: number) => 2 ** (semis / 12);
  let t = v.start;
  if (how.from) {
    const over = how.over ?? 0.15;
    rate.setValueAtTime(at(how.from), t);
    rate.setValueAtTime(at(how.from), t + over * 0.25);
    // slow, then quick, then easing in: how a finger pushes a string
    for (let k = 1; k <= 8; k++) rate.linearRampToValueAtTime(at(how.from * (0.5 + 0.5 * Math.cos((Math.PI * k) / 8))), t + over * (0.25 + (0.75 * k) / 8));
    t += over;
  }
  if (how.vib) {
    // rings straight first, then a quarter of a half step either way, five times a second
    t += 0.28;
    const end = v.start + dur;
    rate.setValueAtTime(1, t);
    for (let k = 1; t + k * 0.0475 < end; k++) rate.linearRampToValueAtTime(at([0.22, 0, -0.22, 0][(k - 1) % 4] * Math.min(1, k / 6)), t + k * 0.0475);
  }
}

/** A note with a known length, on the audio clock. */
export function noteAt(midi: number, when: number, dur: number, vel = 0.75, as: LiveSound = instrument, how: Pick<PhraseEvent, 'from' | 'over' | 'vib' | 'dead'> = {}) {
  if (midi < 21 || midi > 108) return;
  const v = sound(`t${serial++}`, midi, when, vel, as);
  if (how.from || how.vib) shape(v, dur, how);
  release(v, v.start + dur, how.dead ? 0.02 : v.release);
}

const DRUM: Record<DrumName, (sr: number) => Float32Array> = {
  kick: (sr) => renderDrum('kick', sr),
  snare: (sr) => renderDrum('snare', sr),
  hat: (sr) => renderDrum('hat', sr),
  open: (sr) => renderDrum('open', sr),
  ride: (sr) => renderDrum('ride', sr),
  crash: (sr) => renderDrum('crash', sr),
  tom: (sr) => renderDrum('tom', sr),
  floor: (sr) => renderDrum('floor', sr),
  wood: (sr) => level(renderNote('acoustic', 96, 0.05, sr), 0.5),
  tick: (sr) => renderClick(sr, false),
  tick1: (sr) => renderClick(sr, true),
};
export function drumAt(kind: DrumName, when = 0, vel = 0.8) {
  strike(`d${serial++}`, buffer(`drum:${kind}`, DRUM[kind]), when, vel * 0.8, 0, 0.03, false, 0.5);
}

// ------------------------------------------------------------------ the loop

export interface LoopOptions {
  /** read on every step, so changes are heard straight away */
  bpm: () => number;
  /** how late the off-beats come, 0 to 1 of a step */
  swing: () => number;
  /** play step `k` at `t`; `len` is one eighth note */
  step: (k: number, t: number, len: number) => void;
  /** for the display, when the step sounds */
  onStep?: (k: number) => void;
  onStop?: () => void;
}
let loop: { timer: ReturnType<typeof setInterval>; views: Set<ReturnType<typeof setTimeout>>; onStop?: () => void } | null = null;

/** Run in eighth notes until stopped. Only one loop runs at a time. */
export function startLoop(o: LoopOptions) {
  stopLoop();
  stopPhrase();
  stopTransport();
  const c = context();
  let n = 0;
  let next = c.currentTime + 0.1;
  const views = new Set<ReturnType<typeof setTimeout>>();
  const tick = () => {
    if (next < c.currentTime - 0.5) next = c.currentTime + 0.05; // the app was asleep
    while (next < c.currentTime + 0.2) {
      const len = 30 / o.bpm();
      const at = next + (n % 2 ? len * o.swing() : 0);
      const k = n++;
      o.step(k, at, len);
      if (o.onStep) {
        const v = setTimeout(() => (views.delete(v), o.onStep!(k)), Math.max(0, (at - c.currentTime) * 1000));
        views.add(v);
      }
      next += len;
    }
  };
  tick();
  loop = { timer: setInterval(tick, 25), views, onStop: o.onStop };
}
export function stopLoop() {
  if (!loop) return;
  const l = loop;
  loop = null;
  clearInterval(l.timer);
  l.views.forEach(clearTimeout);
  allOff();
  l.onStop?.();
}
export const isLooping = () => loop !== null;

// ------------------------------------------------------------------ phrases

let phrase: { timers: ReturnType<typeof setTimeout>[]; onEnd?: () => void } | null = null;

/** Play a short piece once. Starting another, or stopPhrase, ends this one. */
export function playPhrase(events: Phrase, { inst, onEvent, onEnd }: { inst?: LiveSound; onEvent?: (e: PhraseEvent) => void; onEnd?: () => void } = {}) {
  stopLoop();
  stopPhrase();
  stopTransport();
  const c = context();
  // sounds first, so a long render can't delay the notes
  for (const e of events) for (const m of e.m ?? []) if (m >= 21 && m <= 108) noteSound(e.as ?? inst ?? instrument, m);
  const t0 = c.currentTime + 0.06;
  const p: NonNullable<typeof phrase> = { timers: [], onEnd };
  phrase = p;
  let last = 0;
  for (const e of events) {
    last = Math.max(last, e.t + (e.dur ?? 0.1));
    // each sound is queued just before its time, so stopping leaves nothing behind
    p.timers.push(
      setTimeout(() => {
        if (e.drum) drumAt(e.drum, t0 + e.t, e.vel);
        const vel = (e.vel ?? 0.75) * Math.min(1, 4 / (e.m?.length || 1)) ** 0.25;
        (e.m ?? []).forEach((m, k) => noteAt(m, t0 + e.t + k * (e.strum ?? 0), e.dur ?? 0.5, vel, e.as ?? inst, e));
      }, Math.max(0, e.t * 1000 - 80))
    );
    if (onEvent) p.timers.push(setTimeout(() => onEvent(e), e.t * 1000 + 60));
  }
  p.timers.push(
    setTimeout(() => {
      if (phrase === p) phrase = null;
      onEnd?.();
    }, last * 1000 + 120)
  );
}
export function stopPhrase() {
  if (!phrase) return;
  const p = phrase;
  phrase = null;
  p.timers.forEach(clearTimeout);
  allOff();
  p.onEnd?.();
}
export const isPhrasing = () => phrase !== null;
