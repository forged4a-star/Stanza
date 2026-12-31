/** Unpacks the recorded guitars and bass, once each, for core/audio/samples.ts to play from. */
import { decodeAudioData } from 'react-native-audio-api';
import { hasBank, isSampled, SAMPLED, setBank, type Sampled } from '../core/audio/samples';

const MADE_AT = 44100;
/** what most phones play at, so a recorded note needs no work at all */
const SR = 48000;
interface Pack {
  notes: number[][];
  first: number;
  mp3: string;
}
const PACK: Record<Sampled, () => Promise<Pack>> = {
  acoustic: () => import('./samples/acoustic'),
  electric: () => import('./samples/electric'),
  bass: () => import('./samples/bass'),
};

function bytesOf(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Cut the decoded recording into its notes, without copying them. Decoders put different
 * lengths of silence in front, so the first pick says where it really starts.
 */
export function cut(x: Float32Array, pack: Pick<Pack, 'notes' | 'first'>, sr = MADE_AT): { midi: number; data: Float32Array }[] {
  const k = sr / MADE_AT;
  const [, at, len] = pack.notes[0];
  const end = Math.min(x.length, Math.round((at + len) * k));
  let peak = 0;
  for (let i = 0; i < end; i++) peak = Math.max(peak, Math.abs(x[i]));
  let first = 0;
  while (first < end && Math.abs(x[first]) <= 0.3 * peak) first++;
  const shift = first - Math.round(pack.first * k);
  if (peak < 0.05 || Math.abs(shift) > sr * 0.08) throw new Error('The recording did not decode as expected');
  return pack.notes.map(([midi, a, n]) => {
    const from = Math.max(0, Math.round(a * k) + shift);
    return { midi, data: x.subarray(from, from + Math.round(n * k)) };
  });
}

const loading = new Map<Sampled, Promise<void>>();
/** Resolves when this sound is ready; straight away for the ones that aren't recordings. Never throws: the built-in sound is used instead. */
export function loadInstrument(kind: string): Promise<void> {
  if (!isSampled(kind) || hasBank(kind)) return Promise.resolve();
  let p = loading.get(kind);
  if (!p) {
    p = (async () => {
      try {
        const pack = await PACK[kind]();
        const b = await decodeAudioData(bytesOf(pack.mp3).buffer as ArrayBuffer, SR);
        setBank(kind, { sr: b.sampleRate, notes: cut(b.getChannelData(0), pack, b.sampleRate) });
      } catch (e) {
        console.warn(`Recorded ${kind} unavailable`, e);
      }
    })();
    loading.set(kind, p);
  }
  return p;
}
/** One after another, so a phone isn't asked for everything at once. */
export async function loadInstruments(kinds: readonly string[] = SAMPLED) {
  for (const k of kinds) await loadInstrument(k);
}
