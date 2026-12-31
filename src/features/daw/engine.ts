/**
 * The studio's sound, on the browser's own Web Audio (desktop and web only).
 *
 * Playing and exporting build the same mixer from the same project, so a saved
 * file sounds like what was heard. While playing, notes and recordings are
 * started a quarter of a second ahead from a timer.
 */
import { softClipCurve } from '../../core/audio/softclip';
import { evenOut, soundKey } from '../../core/audio/samples';
import { isSteady, renderClick, renderNote, steadyLoop } from '../../core/audio/synth';
import { renderBass } from '../../core/band/bass';
import { DRUM_KINDS, renderDrum } from '../../core/band/drums';
import { audible, barSteps, beatSteps, clipEnd, heard, songEnd, stepSec, type AudioClip, type Project, type Sound, type Track } from '../../core/daw/project';
import { peaks } from '../../core/daw/wav';
import { loadInstrument, loadInstruments } from '../../audio/instruments';
import { readAudio } from '../../audio/storage';

const RING = 3.2;
const AHEAD = 0.25;
/** a compressor looks this far ahead, so what is heard is this late */
const LOOK = 0.006;
type Ctx = BaseAudioContext;

// ------------------------------------------------------------------ sounds

const sounds = new Map<string, AudioBuffer>();
function toBuffer(x: Float32Array, sr: number): AudioBuffer {
  const b = new AudioBuffer({ length: Math.max(1, x.length), numberOfChannels: 1, sampleRate: sr });
  b.copyToChannel(x as Float32Array<ArrayBuffer>, 0);
  return b;
}
function noteSound(track: Track, p: number, sr: number): AudioBuffer {
  const key = `${track.kind === 'drums' ? 'drums' : soundKey(track.sound)}:${p}:${sr}`;
  let b = sounds.get(key);
  if (!b) {
    if (track.kind === 'drums') b = toBuffer(renderDrum(DRUM_KINDS[p] ?? 'hat', sr), sr);
    else {
      const s = track.sound as Exclude<Sound, 'bass'>;
      const x = track.sound === 'bass' ? renderBass(p, sr).slice() : isSteady(s) ? steadyLoop(s, p, sr) : renderNote(s, p, RING, sr);
      b = toBuffer(evenOut(track.sound, x, 0.9), sr);
    }
    sounds.set(key, b);
  }
  return b;
}
const clicks = new Map<string, AudioBuffer>();
function clickSound(accent: boolean, sr: number): AudioBuffer {
  const key = `${accent}:${sr}`;
  if (!clicks.has(key)) clicks.set(key, toBuffer(renderClick(sr, accent), sr));
  return clicks.get(key)!;
}

const files = new Map<string, AudioBuffer | null>();
const loading = new Map<string, Promise<AudioBuffer | null>>();
/** A recording, decoded once. null when its file is gone. */
export function loadFile(name: string): Promise<AudioBuffer | null> {
  if (files.has(name)) return Promise.resolve(files.get(name)!);
  if (!loading.has(name)) {
    loading.set(
      name,
      (async () => {
        let b: AudioBuffer | null = null;
        try {
          const bytes = await readAudio(name);
          if (bytes) b = await decode(bytes);
        } catch {
          // unreadable counts as missing
        }
        files.set(name, b);
        loading.delete(name);
        return b;
      })()
    );
  }
  return loading.get(name)!;
}
export const fileNow = (name: string) => files.get(name);
export const decode = (bytes: Uint8Array): Promise<AudioBuffer> => context().decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
const shapes = new Map<string, Float32Array>();
/** The loudness of a recording along its length, 100 points a second. */
export function shapeOf(name: string): Float32Array | null {
  const b = files.get(name);
  if (!b) return null;
  if (!shapes.has(name)) shapes.set(name, peaks(b.getChannelData(0), Math.max(1, Math.ceil(b.duration * 100))));
  return shapes.get(name)!;
}

// ------------------------------------------------------------------ the mixer

interface Strip {
  input: GainNode;
  low: BiquadFilterNode;
  mid: BiquadFilterNode;
  high: BiquadFilterNode;
  comp: DynamicsCompressorNode;
  vol: GainNode;
  pan: StereoPannerNode;
  rev: GainNode;
  echo: GainNode;
  meter: AnalyserNode;
}
interface Mixer {
  strips: Map<string, Strip>;
  master: GainNode;
  meter: AnalyserNode;
  click: GainNode;
  rev: ConvolverNode;
  echo: GainNode;
  delay: DelayNode;
}

/** Two seconds of a plain room: noise that dies away, the same every time. */
function room(sr: number): AudioBuffer {
  const n = Math.floor(sr * 2.2);
  const b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr });
  for (let c = 0; c < 2; c++) {
    const x = b.getChannelData(c);
    let s = 12345 + c * 777;
    let soft = 0;
    for (let i = 0; i < n; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      // it gets darker as it fades
      const k = 0.55 - 0.4 * (i / n);
      soft += k * (s / 2147483648 - 1 - soft);
      x[i] = i < sr * 0.012 ? 0 : soft * Math.exp((-3.2 * i) / n) * (1 - i / n);
    }
  }
  return b;
}

function buildMixer(ctx: Ctx): Mixer {
  const master = ctx.createGain();
  const limit = ctx.createWaveShaper();
  limit.curve = softClipCurve() as Float32Array<ArrayBuffer>;
  const meter = ctx.createAnalyser();
  meter.fftSize = 1024;
  master.connect(limit).connect(meter).connect(ctx.destination);
  const rev = ctx.createConvolver();
  rev.buffer = room(ctx.sampleRate);
  rev.connect(master);
  const echo = ctx.createGain();
  const delay = ctx.createDelay(3);
  const back = ctx.createGain();
  back.gain.value = 0.38;
  const dull = ctx.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 3200;
  echo.connect(delay).connect(dull);
  dull.connect(back).connect(delay);
  dull.connect(master);
  const click = ctx.createGain();
  click.connect(ctx.destination);
  return { strips: new Map(), master, meter, click, rev, echo, delay };
}
function buildStrip(ctx: Ctx, m: Mixer): Strip {
  const filter = (type: BiquadFilterType, hz: number) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    return f;
  };
  const s: Strip = { input: ctx.createGain(), low: filter('lowshelf', 160), mid: filter('peaking', 1200), high: filter('highshelf', 5000), comp: ctx.createDynamicsCompressor(), vol: ctx.createGain(), pan: ctx.createStereoPanner(), rev: ctx.createGain(), echo: ctx.createGain(), meter: ctx.createAnalyser() };
  s.mid.Q.value = 0.8;
  s.comp.attack.value = 0.008;
  s.comp.release.value = 0.18;
  s.comp.knee.value = 12;
  s.meter.fftSize = 512;
  s.input.connect(s.low).connect(s.mid).connect(s.high).connect(s.comp).connect(s.vol).connect(s.pan);
  s.pan.connect(m.master);
  s.pan.connect(s.meter);
  s.pan.connect(s.rev).connect(m.rev);
  s.pan.connect(s.echo).connect(m.echo);
  return s;
}
/** Set every knob from the project. `ease`: seconds to glide there, so nothing clicks. */
function apply(ctx: Ctx, m: Mixer, p: Project, ease = 0) {
  const set = (a: AudioParam, v: number) => (ease ? a.setTargetAtTime(v, ctx.currentTime, ease) : (a.value = v));
  const on = new Set(audible(p).map((t) => t.id));
  set(m.master.gain, p.master);
  set(m.delay.delayTime, Math.min(2.9, stepSec(p) * 3));
  for (const [id, s] of m.strips) {
    if (p.tracks.some((t) => t.id === id)) continue;
    s.pan.disconnect();
    m.strips.delete(id);
  }
  for (const t of p.tracks) {
    let s = m.strips.get(t.id);
    if (!s) m.strips.set(t.id, (s = buildStrip(ctx, m)));
    set(s.vol.gain, on.has(t.id) ? t.vol : 0);
    set(s.pan.pan, t.pan);
    set(s.low.gain, t.low);
    set(s.mid.gain, t.mid);
    set(s.high.gain, t.high);
    set(s.comp.threshold, -36 * t.squeeze);
    set(s.comp.ratio, 1 + 5 * t.squeeze);
    set(s.rev.gain, t.reverb * 0.9);
    set(s.echo.gain, t.echo * 0.6);
  }
}

type Voice = { src: AudioBufferSourceNode; end: number };
function strike(ctx: Ctx, strip: Strip, track: Track, p: number, v: number, when: number, hold: number): { src: AudioBufferSourceNode; gain: GainNode; end: number } {
  const b = noteSound(track, p, ctx.sampleRate);
  const src = ctx.createBufferSource();
  src.buffer = b;
  const gain = ctx.createGain();
  src.connect(gain).connect(strip.input);
  const loops = track.kind === 'synth' && track.sound !== 'bass' && isSteady(track.sound);
  src.loop = loops;
  gain.gain.setValueAtTime(loops ? 0 : v, when);
  if (loops) gain.gain.linearRampToValueAtTime(v, when + (track.sound === 'organ' ? 0.012 : 0.12));
  src.start(when);
  // a drum rings out by itself
  const end = track.kind === 'drums' ? when + b.duration : when + (loops ? hold : Math.min(hold, b.duration));
  if (track.kind !== 'drums' && hold < 1e4) letGo(gain, src, end, v, loops ? 0.25 : 0.1);
  return { src, gain, end: end + 0.3 };
}
function letGo(gain: GainNode, src: AudioBufferSourceNode, at: number, v: number, fade: number) {
  gain.gain.setValueAtTime(v, at);
  gain.gain.linearRampToValueAtTime(0, at + fade);
  src.stop(at + fade + 0.02);
}

/** Start the part of a recording that falls between timeline seconds, `when` being where that part begins. */
function startAudio(ctx: Ctx, strip: Strip, c: AudioClip, when: number, into: number, most: number): Voice | null {
  const b = files.get(c.file);
  const dur = Math.min(c.dur - into, most);
  if (!b || dur <= 0.002) return null;
  const src = ctx.createBufferSource();
  src.buffer = b;
  const gain = ctx.createGain();
  src.connect(gain).connect(strip.input);
  // its own fades, and at least a few milliseconds at each cut so it never clicks
  const fin = Math.max(0.004, Math.min(c.fadeIn, c.dur / 2));
  const fout = Math.max(0.006, Math.min(c.fadeOut, c.dur / 2));
  const levelAt = (x: number) => c.gain * Math.min(1, x / fin, (c.dur - x) / fout);
  const g = gain.gain;
  g.setValueAtTime(0, when);
  const points = [into + 0.004, fin, c.dur - fout].filter((x) => x >= into + 0.004 && x < into + dur - 0.004).sort((a, z) => a - z);
  for (const x of points) g.linearRampToValueAtTime(Math.max(0, levelAt(x)), when + x - into);
  const cut = into + dur < c.dur - 0.001;
  if (cut) g.linearRampToValueAtTime(Math.max(0, levelAt(into + dur - 0.004)), when + dur - 0.004);
  g.linearRampToValueAtTime(0, when + dur);
  src.start(when, c.from + into, dur + 0.01);
  return { src, end: when + dur + 0.05 };
}

/**
 * Start everything between two steps. `time` turns a step into a clock time.
 * `first`: also what is already sounding at `a`. Nothing recorded goes past `stop`.
 */
function schedule(ctx: Ctx, m: Mixer, p: Project, a: number, b: number, time: (step: number) => number, opts: { first: boolean; stop: number; click: boolean }): Voice[] {
  const sec = stepSec(p);
  const out: Voice[] = [];
  for (const t of p.tracks) {
    const strip = m.strips.get(t.id);
    if (!strip) continue;
    for (const c of t.clips) {
      if (c.at >= b || clipEnd(c, p) <= a) continue;
      if (c.kind === 'audio') {
        if (c.at < a && !opts.first) continue;
        const from = Math.max(a, c.at);
        const v = startAudio(ctx, strip, c, time(from), (from - c.at) * sec, (opts.stop - from) * sec);
        if (v) out.push(v);
      } else for (const n of heard(c)) if (n.at >= a - 1e-6 && n.at < b - 1e-6) out.push(strike(ctx, strip, t, n.p, n.v, time(n.at), Math.max(0.03, (Math.min(n.end, opts.stop) - n.at) * sec)));
    }
  }
  if (opts.click) {
    const beat = beatSteps(p);
    for (let s = Math.ceil(a / beat - 1e-6) * beat; s < b - 1e-6; s += beat) out.push(tick(ctx, m, s % barSteps(p) === 0, time(s)));
  }
  return out;
}
function tick(ctx: Ctx, m: Mixer, accent: boolean, when: number): Voice {
  const src = ctx.createBufferSource();
  src.buffer = clickSound(accent, ctx.sampleRate);
  src.connect(m.click);
  src.start(when);
  return { src, end: when + 0.1 };
}

// ------------------------------------------------------------------ playing

let ctx: AudioContext | null = null;
let mixer: Mixer | null = null;
let project: Project | null = null;
let voices: Voice[] = [];
let timer: ReturnType<typeof setInterval> | null = null;
/** each stretch played: from this clock time, from this step */
let runs: { time: number; step: number }[] = [];
let cursor = 0;
let first = true;
let looping = false;
let recording = false;
let resting = 0;
let onStop: () => void = () => {};

export function context(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 });
    mixer = buildMixer(ctx);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
export const whenStopped = (f: () => void) => void (onStop = f);
export const isPlaying = () => !!timer;

/** Where the sound is now, in steps. */
export function position(): number {
  if (!timer || !project) return resting;
  const now = ctx!.currentTime - LOOK - (ctx!.outputLatency || 0);
  let run = runs[0];
  for (const r of runs) if (r.time <= now) run = r;
  return Math.max(0, run.step + Math.max(0, now - run.time) / stepSec(project));
}
export function seek(step: number) {
  resting = Math.max(0, step);
  if (timer) begin(resting);
}

/** Take in an edited project. While playing, a change to what is played starts it again from the same spot. */
export function setProject(p: Project) {
  const old = project;
  const at = old ? position() : 0;
  project = p;
  if (!ctx || !mixer) return;
  apply(ctx, mixer, p, 0.015);
  if (!timer || recording || !old) return;
  const same = old.bpm === p.bpm && old.click === p.click && old.loop === p.loop && old.tracks.length === p.tracks.length && old.tracks.every((t, i) => t.clips === p.tracks[i].clips && t.sound === p.tracks[i].sound);
  if (same) return;
  if (restart) clearTimeout(restart);
  if (old.bpm !== p.bpm) begin(at);
  // a drag changes things many times a second: start again once it settles
  else restart = setTimeout(() => timer && !recording && begin(position()), 120);
}
let restart: ReturnType<typeof setTimeout> | null = null;

function hush() {
  for (const v of voices) {
    try {
      v.src.stop();
      v.src.disconnect();
    } catch {
      // already over
    }
  }
  voices = [];
}
/** `lead`: seconds before the first sound */
function begin(step: number, lead = 0.06) {
  const c = context();
  hush();
  apply(c, mixer!, project!);
  runs = [{ time: c.currentTime + lead, step }];
  cursor = step;
  first = true;
  looping = project!.loop.on && !recording && step < project!.loop.b;
  pump();
  timer ??= setInterval(pump, 40);
}
function pump() {
  const c = ctx!;
  const p = project!;
  const sec = stepSec(p);
  voices = voices.filter((v) => v.end > c.currentTime);
  for (let guard = 0; guard < 500; guard++) {
    const run = runs[runs.length - 1];
    const time = (s: number) => Math.max(c.currentTime, run.time + (s - run.step) * sec);
    if (run.time + (cursor - run.step) * sec > c.currentTime + AHEAD) break;
    const stop = looping ? p.loop.b : Infinity;
    const next = Math.min(cursor + 1, stop);
    voices.push(...schedule(c, mixer!, p, cursor, next, time, { first, stop, click: p.click || (recording && p.countIn) }));
    first = false;
    cursor = next;
    if (looping && cursor >= stop) {
      runs.push({ time: run.time + (stop - run.step) * sec, step: p.loop.a });
      if (runs.length > 8) runs.shift();
      cursor = p.loop.a;
      first = true;
    }
  }
  if (!looping && !recording && position() > Math.max(songEnd(p), 16) + barSteps(p)) stop();
}
/** Decode what is on the timeline, and play. */
export async function play(from = resting) {
  if (!project) return;
  context();
  await Promise.all([...new Set(project.tracks.flatMap((t) => t.clips.flatMap((c) => (c.kind === 'audio' ? [c.file] : []))))].map(loadFile));
  begin(from);
}
export function stop() {
  if (!timer) return;
  resting = position();
  clearInterval(timer);
  timer = null;
  hush();
  onStop();
}

/** How loud a track (or the whole mix) is right now, 0 to 1. */
const scope = new Float32Array(1024);
export function loudness(id: string | null): number {
  const a = id === null ? mixer?.meter : mixer?.strips.get(id)?.meter;
  if (!a) return 0;
  const x = scope.subarray(0, a.fftSize) as Float32Array<ArrayBuffer>;
  a.getFloatTimeDomainData(x);
  let m = 0;
  for (const v of x) m = Math.max(m, Math.abs(v));
  return m;
}

/** Get the sounds a project needs ready, a few at a time, so the first play is not late. */
export function warm(p: Project) {
  const todo = new Map<string, [Track, number]>();
  for (const t of p.tracks) for (const c of t.clips) if (c.kind === 'notes') for (const n of c.notes) todo.set(`${t.kind}${t.sound}${n.p}`, [t, n.p]);
  const all = [...todo.values()];
  const next = () => {
    const x = all.shift();
    if (!x) return;
    noteSound(x[0], x[1], ctx?.sampleRate ?? 48000);
    setTimeout(next, 4);
  };
  void Promise.all([...new Set(all.map((x) => x[0].sound))].map(loadInstrument)).then(next);
}

// ------------------------------------------------------------------ playing by hand

const held = new Map<string, { src: AudioBufferSourceNode; gain: GainNode; v: number }>();
export function noteOn(id: string, track: Track, p: number, v = 0.7) {
  const c = context();
  if (project) apply(c, mixer!, project);
  const strip = mixer!.strips.get(track.id);
  if (!strip) return;
  noteOff(id);
  const x = strike(c, strip, track, p, v, c.currentTime, 1e5);
  if (track.kind !== 'drums') held.set(id, { ...x, v });
}
export function noteOff(id: string) {
  const x = held.get(id);
  if (!x) return;
  held.delete(id);
  try {
    x.gain.gain.cancelScheduledValues(ctx!.currentTime);
    letGo(x.gain, x.src, ctx!.currentTime, x.v, 0.12);
  } catch {
    // it had already rung out
  }
}

// ------------------------------------------------------------------ recording

const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor {
  process(inputs) {
    const x = inputs[0];
    if (x && x[0]) {
      const m = new Float32Array(x[0].length);
      for (const ch of x) for (let i = 0; i < m.length; i++) m[i] += ch[i] / x.length;
      this.port.postMessage({ at: currentFrame, x: m }, [m.buffer]);
    }
    return true;
  }
})`;
let tapReady: Promise<void> | null = null;
export interface Recorded {
  samples: Float32Array;
  sampleRate: number;
}
let mic: { stream: MediaStream; node: AudioWorkletNode; src: MediaStreamAudioSourceNode; blocks: { at: number; x: Float32Array }[]; loud: number[]; from: number } | null = null;

/** Milliseconds a recording is moved earlier on top of what the computer reports, for this machine. */
export const getNudge = () => Number(localStorage.getItem('stanza.studio.nudge')) || 0;
export const setNudge = (ms: number) => localStorage.setItem('stanza.studio.nudge', String(ms));
export const getInput = () => localStorage.getItem('stanza.studio.input') ?? '';
export const setInput = (id: string) => localStorage.setItem('stanza.studio.input', id);

/** Open the microphone. Throws when it is refused or missing. */
async function openMic() {
  const c = context();
  tapReady ??= c.audioWorklet.addModule(URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' })));
  await tapReady;
  const id = getInput();
  const plain = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  const stream = await navigator.mediaDevices.getUserMedia({ audio: id ? { ...plain, deviceId: { ideal: id } } : plain });
  const src = c.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(c, 'tap', { numberOfOutputs: 1 });
  const quiet = c.createGain();
  quiet.gain.value = 0;
  src.connect(node).connect(quiet).connect(c.destination);
  const m = { stream, node, src, blocks: [] as { at: number; x: Float32Array }[], loud: [] as number[], from: 0 };
  let n = 0;
  let top = 0;
  node.port.onmessage = (e: MessageEvent<{ at: number; x: Float32Array }>) => {
    m.blocks.push(e.data);
    if (e.data.at < m.from * c.sampleRate) return;
    // about 50 points a second, to draw it as it comes
    for (const v of e.data.x) top = Math.max(top, Math.abs(v));
    if (++n % 8 === 0) (m.loud.push(top), (top = 0));
  };
  mic = m;
}
/** What has been recorded so far, 50 points a second (roughly). */
export const recordingShape = () => ({ points: mic?.loud ?? [], each: ctx ? (128 * 8) / ctx.sampleRate : 0.02 });

let turn = 0;
function closeMic() {
  const m = mic;
  mic = null;
  if (!m) return;
  m.node.port.onmessage = null;
  m.node.disconnect();
  m.src.disconnect();
  m.stream.getTracks().forEach((t) => t.stop());
}

/** Play from `step` and record the microphone, or only keep time for notes played by hand. */
export async function record(step: number, withMic: boolean) {
  if (!project) return;
  const me = ++turn;
  context();
  if (withMic) await openMic();
  const p = project;
  await Promise.all(p.tracks.flatMap((t) => t.clips.flatMap((c) => (c.kind === 'audio' ? [loadFile(c.file)] : []))));
  // stopped again while the microphone was opening
  if (me !== turn) return closeMic();
  const c = context();
  recording = true;
  const lead = p.countIn ? barSteps(p) * stepSec(p) + 0.1 : 0.1;
  begin(step, lead);
  if (mic) mic.from = runs[0].time;
  if (p.countIn) {
    const beat = beatSteps(p);
    for (let s = 0; s < barSteps(p); s += beat) voices.push(tick(c, mixer!, s === 0, runs[0].time - (barSteps(p) - s) * stepSec(p)));
  }
}
/** True once the count-in is over. */
export const rolling = () => recording && !!ctx && ctx.currentTime >= runs[0].time;

/** Stop, and hand back what the microphone heard, lined up with where recording began. */
export function finishRecording(): Recorded | null {
  const c = context();
  turn++;
  const m = mic;
  const from = m?.from ?? 0;
  // sung in time with what was heard, which came out this much late
  const late = LOOK + (c.outputLatency || c.baseLatency || 0) + getNudge() / 1000;
  stop();
  recording = false;
  closeMic();
  if (!m) return null;
  if (!m.blocks.length) return null;
  const start = Math.round((from + late) * c.sampleRate);
  const end = m.blocks[m.blocks.length - 1].at + 128;
  if (end <= start) return null;
  const samples = new Float32Array(end - start);
  for (const b of m.blocks) {
    const o = b.at - start;
    if (o + b.x.length <= 0) continue;
    samples.set(o < 0 ? b.x.subarray(-o) : b.x, Math.max(0, o));
  }
  return { samples, sampleRate: c.sampleRate };
}

// ------------------------------------------------------------------ saving a file

/** The mix between two steps, as sound: every track, or just one. */
export async function bounce(p: Project, a: number, b: number, only?: string, tail = 2.5): Promise<AudioBuffer> {
  const sr = 48000;
  await loadInstruments(p.tracks.map((t) => t.sound));
  await Promise.all(p.tracks.flatMap((t) => t.clips.flatMap((c) => (c.kind === 'audio' ? [loadFile(c.file)] : []))));
  const sec = stepSec(p);
  const off = new OfflineAudioContext(2, Math.ceil(((b - a) * sec + tail) * sr), sr);
  const m = buildMixer(off);
  // on its own, a track is heard even if it is muted in the mix
  const q = only ? { ...p, tracks: p.tracks.filter((t) => t.id === only).map((t) => ({ ...t, mute: false, solo: false })) } : p;
  apply(off, m, q);
  schedule(off, m, q, a, b, (s) => (s - a) * sec, { first: true, stop: b, click: false });
  return off.startRendering();
}
