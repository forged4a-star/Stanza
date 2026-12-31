/**
 * Drum sounds made from arithmetic (no recordings, so nothing is added to the
 * app's size and every hit is identical run to run). Noise comes from a fixed
 * seed, so tests can compare sounds exactly.
 */
export type DrumKind = 'kick' | 'snare' | 'hat' | 'open' | 'crash' | 'tom' | 'ride' | 'floor';
export const DRUM_KINDS: DrumKind[] = ['kick', 'snare', 'hat', 'open', 'crash', 'tom'];

function noise(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2147483648 - 1;
  };
}

/** one-pole high-pass, in place */
function highPass(x: Float32Array, sr: number, hz: number) {
  const a = 1 / (1 + (2 * Math.PI * hz) / sr);
  let px = 0;
  let py = 0;
  for (let i = 0; i < x.length; i++) {
    const y = a * (py + x[i] - px);
    px = x[i];
    py = y;
    x[i] = y;
  }
}

const cache = new Map<string, Float32Array>();

export function renderDrum(kind: DrumKind, sr: number): Float32Array {
  const key = `${kind}:${sr}`;
  const hit = cache.get(key);
  if (hit) return hit.slice();
  const len = (s: number) => Math.max(1, Math.floor(s * sr));
  let x: Float32Array;
  switch (kind) {
    case 'kick': {
      // a sine that drops from 150 Hz to 48 Hz, with a short click on top
      x = new Float32Array(len(0.42));
      let ph = 0;
      for (let i = 0; i < x.length; i++) {
        const t = i / sr;
        const f = 48 + 102 * Math.exp(-t * 28);
        ph += (2 * Math.PI * f) / sr;
        x[i] = 0.78 * Math.sin(ph) * Math.exp(-t * 7) + (i < sr * 0.004 ? 0.18 * (1 - i / (sr * 0.004)) : 0);
      }
      break;
    }
    case 'tom':
    case 'floor': {
      const low = kind === 'floor';
      x = new Float32Array(len(low ? 0.55 : 0.35));
      let ph = 0;
      for (let i = 0; i < x.length; i++) {
        const t = i / sr;
        ph += (2 * Math.PI * (low ? 72 + 38 * Math.exp(-t * 18) : 110 + 60 * Math.exp(-t * 20))) / sr;
        x[i] = 0.7 * Math.sin(ph) * Math.exp(-t * (low ? 6 : 9));
      }
      break;
    }
    case 'ride': {
      // tones that don't belong together, like bronze, with a stick on top and a thin wash under
      x = new Float32Array(len(1.1));
      const n = noise(19);
      const bell = [523, 1187, 1913, 2741, 3517, 4409, 5333, 6521];
      for (let i = 0; i < x.length; i++) {
        const t = i / sr;
        let y = 0;
        for (let k = 0; k < bell.length; k++) y += Math.sin(2 * Math.PI * bell[k] * t + k) * Math.exp(-t * (3 + k)) * (k < 2 ? 0.35 : 1);
        x[i] = 0.07 * y + n() * (0.5 * Math.exp(-t * 180) + 0.1 * Math.exp(-t * 4));
      }
      highPass(x, sr, 900);
      let m = 1e-9;
      for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
      for (let i = 0; i < x.length; i++) x[i] *= 0.5 / m;
      break;
    }
    case 'snare': {
      // a body tone plus bright noise
      x = new Float32Array(len(0.25));
      const n = noise(7);
      const body = new Float32Array(x.length);
      for (let i = 0; i < x.length; i++) {
        const t = i / sr;
        body[i] = 0.45 * Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 30);
        x[i] = n() * Math.exp(-t * 16);
      }
      highPass(x, sr, 1500);
      for (let i = 0; i < x.length; i++) x[i] = 0.55 * x[i] + body[i];
      break;
    }
    case 'hat':
    case 'open':
    case 'crash': {
      const secs = kind === 'hat' ? 0.06 : kind === 'open' ? 0.32 : 1.4;
      const decay = kind === 'hat' ? 70 : kind === 'open' ? 9 : 2.6;
      x = new Float32Array(len(secs));
      const n = noise(kind === 'hat' ? 11 : kind === 'open' ? 13 : 17);
      for (let i = 0; i < x.length; i++) x[i] = n() * Math.exp((-i / sr) * decay);
      highPass(x, sr, kind === 'crash' ? 4000 : 7000);
      highPass(x, sr, kind === 'crash' ? 4000 : 7000);
      const level = kind === 'crash' ? 0.6 : 0.5;
      let m = 1e-9;
      for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
      for (let i = 0; i < x.length; i++) x[i] *= level / m;
      break;
    }
  }
  // a tiny fade at the very end so a hit never stops on a click
  const fade = Math.min(x.length, Math.floor(sr * 0.003));
  for (let i = 0; i < fade; i++) x[x.length - 1 - i] *= i / fade;
  cache.set(key, x);
  return x.slice();
}
