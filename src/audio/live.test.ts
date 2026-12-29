import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * A fake of the NATIVE engine's behaviour, strict where the real one is:
 *  - the clock only moves when the test says so
 *  - buffers are played frame-for-frame, so a buffer made at the wrong sample
 *    rate would play at the wrong speed (the real engine does not convert)
 *  - stop() before start() throws
 */
const state = vi.hoisted(() => ({
  time: 0,
  contextRate: 48000,
  bufferRates: [] as number[],
  sources: [] as { start: number; stop: number | null; bufferRate: number; gainNode: unknown; disconnected: boolean; buffer: unknown }[],
  gains: [] as { disconnected: boolean; connectedTo: unknown; events: { type: string; value: number; time: number }[]; value: number }[],
  endedHandlersSet: 0,
  curve: null as Float32Array | null,
  masterRamps: [] as number[],
  buffers: [] as { length: number; rate: number; data: Float32Array | null }[],
  latency: '' as string,
}));

vi.mock('react-native-audio-api', () => {
  class Param {
    value = 1;
    constructor(private rec?: { events: { type: string; value: number; time: number }[] }) {}
    setValueAtTime(value: number, time: number) {
      this.rec?.events.push({ type: 'set', value, time });
      this.value = value;
    }
    linearRampToValueAtTime(value: number, time: number) {
      this.rec?.events.push({ type: 'ramp', value, time });
      state.masterRamps.push(value);
    }
    cancelScheduledValues(time: number) {
      if (this.rec) this.rec.events = this.rec.events.filter((e) => e.time < time);
    }
  }
  class GainNode {
    rec = { disconnected: false, connectedTo: null as unknown, events: [] as { type: string; value: number; time: number }[], value: 1 };
    gain: Param;
    constructor() {
      this.gain = new Param(this.rec);
      state.gains.push(this.rec);
    }
    connect(to: unknown) {
      this.rec.connectedTo = to;
    }
    disconnect() {
      this.rec.disconnected = true;
    }
  }
  class WaveShaper {
    connect() {}
    set curve(c: Float32Array | null) {
      state.curve = c;
    }
  }
  class BufferSource {
    buffer: { rate: number; data?: Float32Array | null } | null = null;
    started = false;
    loop = false;
    rec = { start: -1, stop: null as number | null, bufferRate: 0, gainNode: null as unknown, disconnected: false, buffer: null as unknown };
    set onended(_: unknown) {
      state.endedHandlersSet++;
    }
    connect(to: unknown) {
      this.rec.gainNode = to;
    }
    disconnect() {
      this.rec.disconnected = true;
    }
    start(t: number) {
      this.started = true;
      this.rec.start = t;
      this.rec.bufferRate = this.buffer!.rate;
      this.rec.buffer = this.buffer;
      (this.rec as { loop?: boolean }).loop = this.loop;
      state.sources.push(this.rec);
    }
    stop(t: number) {
      if (!this.started) throw new Error('InvalidStateError: stop() before start()');
      this.rec.stop = t;
    }
  }
  class AudioContext {
    constructor(opts?: { latencyHint?: string }) {
      state.latency = opts?.latencyHint ?? 'interactive';
    }
    close() {
      return Promise.resolve();
    }
    destination = {};
    state = 'running';
    get sampleRate() {
      return state.contextRate;
    }
    get currentTime() {
      return state.time;
    }
    createGain() {
      return new GainNode();
    }
    createWaveShaper() {
      return new WaveShaper();
    }
    createBufferSource() {
      return new BufferSource();
    }
    createBuffer(_c: number, len: number, rate: number) {
      state.bufferRates.push(rate);
      const b = { length: len, rate, data: null as Float32Array | null, copyToChannel(d: Float32Array) { b.data = d.slice(); } };
      state.buffers.push(b);
      return b;
    }
  }
  return { AudioContext };
});

import { INSTRUMENTS, renderNote } from '../core/audio/synth';
import { allOff, liveVoices, noteAt, noteOff, noteOn, playPhrase, startLoop, stopLoop, stopPhrase } from './live';

beforeEach(() => {
  stopLoop();
  stopPhrase();
  allOff();
  vi.useFakeTimers();
  state.time += 100;
  state.sources = [];
  state.latency = '';
});
const sounding = () => state.sources.filter((s) => s.stop === null || s.stop > state.time + 0.6).length;

describe('the piano under your fingers', () => {
  it('re-striking a key stops its old note, so nothing is left ringing', () => {
    noteOn('k60', 60);
    noteOn('k60', 60);
    expect(state.sources).toHaveLength(2);
    expect(state.sources[0].stop).not.toBeNull();
    expect(state.sources[1].stop).toBeNull();
    noteOff('k60');
    expect(sounding()).toBe(0);
    noteOff('never-pressed');
  });
  it('allOff leaves nothing sounding, whatever was held', () => {
    for (let i = 0; i < 6; i++) noteOn(`m${i}`, 48 + i * 4, { inst: 'organ' });
    expect(liveVoices()).toBe(6);
    allOff();
    expect(liveVoices()).toBe(0);
    expect(sounding()).toBe(0);
  });
  it('ten fingers and a big macro never pile up without limit', () => {
    for (let i = 0; i < 80; i++) noteOn(`x${i}`, 21 + (i % 80));
    expect(liveVoices()).toBeLessThanOrEqual(32);
  });
  it('organ and strings loop, so they last as long as the key is down; a piano note dies away', () => {
    noteOn('a', 60, { inst: 'organ' });
    noteOn('b', 60, { inst: 'piano' });
    expect(state.sources.map((s) => !!(s as { loop?: boolean }).loop)).toEqual([true, false]);
  });
  it('a timed note is told when to stop', () => {
    noteAt(60, state.time + 0.1, 0.5, 0.8, 'piano');
    expect(state.sources[0].start).toBeCloseTo(state.time + 0.1);
    expect(state.sources[0].stop!).toBeGreaterThan(state.time + 0.6 - 0.001);
  });
});

describe('the loop', () => {
  it('swings the off-beats and stops dead', () => {
    const at: number[] = [];
    startLoop({ bpm: () => 120, swing: () => 0.5, step: (_k, t) => at.push(t) });
    for (let i = 0; i < 60; i++) {
      state.time += 0.025;
      vi.advanceTimersByTime(25);
    }
    expect(at.length).toBeGreaterThan(5);
    expect(at[1] - at[0]).toBeCloseTo(0.375);
    expect(at[2] - at[0]).toBeCloseTo(0.5);
    stopLoop();
    const n = at.length;
    state.time += 1;
    vi.advanceTimersByTime(1000);
    expect(at.length).toBe(n);
  });
});

describe('a phrase', () => {
  it('lights each event, ends once, and a new one replaces the last', () => {
    const seen: number[] = [];
    let ended = 0;
    playPhrase([{ t: 0, m: [60], dur: 0.2, i: 0 }, { t: 0.2, m: [], i: 1 }, { t: 0.4, m: [64], dur: 0.2, i: 2 }], { onEvent: (e) => seen.push(e.i!), onEnd: () => ended++ });
    vi.advanceTimersByTime(1500);
    expect(seen).toEqual([0, 1, 2]);
    expect(ended).toBe(1);
    playPhrase([{ t: 0, m: [60], dur: 1 }], { onEnd: () => ended++ });
    playPhrase([{ t: 0, m: [62], dur: 0.1 }], { onEnd: () => ended++ });
    vi.advanceTimersByTime(3000);
    expect(ended).toBe(3);
  });
  it('an empty phrase just ends', () => {
    let ended = 0;
    playPhrase([], { onEnd: () => ended++ });
    vi.advanceTimersByTime(500);
    expect(ended).toBe(1);
  });
});

describe('every sound', () => {
  it('is finite, audible, and starts and ends at silence, from the bottom of the piano to the top', () => {
    for (const { id } of INSTRUMENTS)
      for (const midi of [21, 60, 108]) {
        const x = renderNote(id, midi, 0.5, 22050);
        let peak = 0;
        for (const v of x) {
          if (!Number.isFinite(v)) throw new Error(`${id} ${midi} not finite`);
          peak = Math.max(peak, Math.abs(v));
        }
        expect(peak, `${id} ${midi}`).toBeGreaterThan(0.005);
        expect(Math.abs(x[0])).toBeLessThan(peak * 0.1);
        expect(Math.abs(x[x.length - 1])).toBeLessThan(peak * 0.02);
      }
    expect(INSTRUMENTS.map((x) => x.id)).toEqual(['piano', 'epiano', 'acoustic', 'electric', 'organ', 'strings', 'pad']);
  });
});
