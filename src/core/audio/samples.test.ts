import { afterEach, describe, expect, it, vi } from 'vitest';
import { cut } from '../../audio/instruments';
import * as acoustic from '../../audio/samples/acoustic';
import * as bass from '../../audio/samples/bass';
import * as electric from '../../audio/samples/electric';
import { renderBass } from '../band/bass';
import { midiToFreq } from '../music/theory';
import { hasBank, renderSample, setBank, soundKey } from './samples';
import { renderNote } from './synth';

vi.mock('react-native-audio-api', () => ({ decodeAudioData: () => Promise.reject(new Error('no audio here')) }));

const SR = 44100;
const tone = (midi: number, sr = SR, secs = 2) => Float32Array.from({ length: sr * secs }, (_, i) => 0.6 * Math.sin((2 * Math.PI * midiToFreq(midi) * i) / sr));
/** how far from true, in hundredths of a half step: from how fast the phase turns against the right pitch */
function centsOff(x: Float32Array, midi: number, sr = SR): number {
  const f = midiToFreq(midi);
  const w = Math.floor(0.2 * sr);
  const phase = (at: number) => {
    let re = 0;
    let im = 0;
    for (let i = 0; i < w; i++) {
      const g = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / w);
      const a = (2 * Math.PI * f * (at + i)) / sr;
      re += g * x[at + i] * Math.cos(a);
      im -= g * x[at + i] * Math.sin(a);
    }
    return Math.atan2(im, re);
  };
  const hop = Math.floor(0.01 * sr);
  let sum = 0;
  const n = 20;
  for (let k = 0; k < n; k++) {
    let d = phase(8000 + (k + 1) * hop) - phase(8000 + k * hop);
    d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
    sum += d;
  }
  return 1200 * Math.log2(1 + (sum / n / (2 * Math.PI)) * (sr / hop) / f);
}
afterEach(() => (['bass', 'electric', 'acoustic'] as const).forEach((k) => setBank(k, null)));

describe('recorded instruments', () => {
  it('any note is moved from the nearest recording to exact pitch, at any output rate', () => {
    setBank('electric', { sr: SR, notes: [{ midi: 52, data: tone(52) }, { midi: 57, data: tone(57) }] });
    for (const sr of [44100, 48000, 22050]) for (const m of [50, 52, 54, 55, 57, 60]) expect(Math.abs(centsOff(renderSample('electric', m, 1, sr)!, m, sr)), `${m} at ${sr}`).toBeLessThan(0.5);
  });
  it('starts and ends at silence, and stops when asked', () => {
    setBank('acoustic', { sr: SR, notes: [{ midi: 60, data: tone(60) }] });
    const x = renderSample('acoustic', 60, 0.5, SR)!;
    expect(x.length).toBeLessThan(SR * 0.65);
    expect([Math.abs(x[0]), Math.abs(x[x.length - 1])].every((v) => v < 0.01)).toBe(true);
  });
  it('is used by the guitars and the bass once loaded, and not mixed up with sounds kept from before', () => {
    expect([hasBank('bass'), soundKey('bass'), renderSample('bass', 40, 1, SR)]).toEqual([false, 'bass', null]);
    const before = renderBass(40, SR);
    setBank('bass', { sr: SR, notes: [{ midi: 40, data: tone(40) }] });
    expect(soundKey('bass')).not.toBe('bass');
    expect(renderBass(40, SR)).not.toBe(before);
    expect(Math.abs(centsOff(renderBass(43, SR), 43))).toBeLessThan(0.5);
  });
  it('the built-in guitar, used until then, is in tune too', () => {
    for (const m of [40, 52, 64, 69, 76, 81]) expect(Math.abs(centsOff(renderNote('acoustic', m, 1.5, SR), m)), `${m}`).toBeLessThan(2.5);
  });
  it('cuts a pack at the same places however much silence a decoder adds, and refuses a wrong one', () => {
    const pack = { notes: [[60, 4410, 9000], [62, 14000, 2000]], first: 4420 };
    const make = (lead: number) => {
      const x = new Float32Array(20000 + lead);
      x[4420 + lead] = 0.9;
      x[14010 + lead] = 0.5;
      return x;
    };
    for (const lead of [0, 1105, 2257]) {
      const [a, b] = cut(make(lead), pack);
      expect([a.midi, a.data[10] > 0.8, b.data[10] > 0.4]).toEqual([60, true, true]);
    }
    expect(() => cut(new Float32Array(20000), pack)).toThrow();
  });
  it('the packs cover what the instruments can play, with no gap wider than five frets', () => {
    for (const [p, lo, hi] of [[bass, 28, 55], [electric, 40, 84], [acoustic, 40, 72]] as const) {
      const m = p.notes.map((n) => n[0]);
      expect(m[0] <= lo + 0 && m[m.length - 1] >= hi).toBe(true);
      for (let i = 1; i < m.length; i++) expect(m[i] - m[i - 1]).toBeLessThanOrEqual(5);
    }
  });
});
