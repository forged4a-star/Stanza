/**
 * Plays the tape beside the words: one line round and round, or the whole
 * page in order. Also keeps how loud each take is, for drawing it.
 */
import { useEffect } from 'react';
import { setAudioModeAsync } from 'expo-audio';
import { create } from 'zustand';
import { decodeStored } from '../../audio/decode';
import { outputRate, playVoice } from '../../audio/engine';
import { levelsOf, lineAtMs, type Clip, type Run } from '../../core/page/tape';
import type { Recording } from '../../core/model';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { toast } from '../../ui/Dialogs';

interface Deck {
  mode: 'loop' | 'all' | null;
  /** the line being heard */
  lineId: string | null;
}
export const useDeck = create<Deck>(() => ({ mode: null, lineId: null }));

let voice: ReturnType<typeof playVoice> | null = null;
/** what is sounding, and the lines in it */
let run: Run | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;
let turn = 0;
/** the last two takes heard, ready to play again at once */
const heard = new Map<string, Float32Array>();

async function samplesOf(rec: Recording, rate: number): Promise<Float32Array> {
  const got = heard.get(rec.id);
  if (got) return got;
  const { samples } = await decodeStored(rec.file, rate);
  heard.set(rec.id, samples);
  if (heard.size > 2) heard.delete(heard.keys().next().value!);
  return samples;
}

/** a stretch of it, with soft edges so nothing clicks */
function slice(all: Float32Array, rate: number, c: { from: number; to: number }): Float32Array {
  const a = Math.min(all.length - 1, Math.floor((c.from / 1000) * rate));
  const out = all.slice(Math.max(0, a), Math.max(a + 1, Math.ceil((c.to / 1000) * rate)));
  const edge = Math.min(Math.floor(rate * 0.012), out.length >> 1);
  for (let i = 0; i < edge; i++) {
    out[i] *= i / edge;
    out[out.length - 1 - i] *= i / edge;
  }
  return out;
}

export function stopDeck() {
  turn++;
  voice?.stop();
  voice = null;
  run = null;
  if (ticker) clearInterval(ticker);
  ticker = null;
  if (useDeck.getState().mode) useDeck.setState({ mode: null, lineId: null });
}

/** where the tape is, in milliseconds of its take */
export const deckAt = () => (voice && run ? run.from + voice.at() * 1000 : null);

async function start(r: Run, rec: Recording, loop: boolean, onEnd?: () => void) {
  const mine = turn;
  try {
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
    const rate = outputRate();
    const all = await samplesOf(rec, rate);
    if (mine !== turn) return;
    run = r;
    voice = playVoice(slice(all, rate, r), { loop, onEnd });
  } catch (e) {
    if (mine !== turn) return;
    console.warn(e);
    stopDeck();
    toast('That take could not be played.');
  }
}

export function loopLine(lineId: string, clip: Clip, rec: Recording) {
  stopDeck();
  useDeck.setState({ mode: 'loop', lineId });
  void start({ ...clip, lines: [{ lineId, from: clip.from, to: clip.to }] }, rec, true);
}

/** The page from top to bottom. */
export function playAll(runs: Run[], recordings: Recording[]) {
  stopDeck();
  const next = (i: number) => {
    const r = runs[i];
    const rec = r && recordings.find((x) => x.id === r.recordingId);
    if (!rec) return stopDeck();
    voice = null;
    useDeck.setState({ mode: 'all', lineId: r.lines[0].lineId });
    void start(r, rec, false, () => next(i + 1));
  };
  next(0);
  ticker = setInterval(() => {
    const at = deckAt();
    if (at === null || !run) return;
    const lineId = lineAtMs(run, at);
    if (lineId !== useDeck.getState().lineId) useDeck.setState({ lineId });
  }, 80);
}

/** A line was marked while listening: what is heard from here on belongs to `to`. */
export function markDeck(at: number, to: string) {
  if (!run) return;
  const i = run.lines.findIndex((l) => l.lineId === useDeck.getState().lineId);
  if (i < 0) return;
  const cur = run.lines[i];
  run.lines.splice(i, 1, { ...cur, to: at }, { lineId: to, from: at, to: cur.to });
  useDeck.setState({ lineId: to });
}

// ------------------------------------------------------------------ how loud each take is

export const useLevels = create<Record<string, number[]>>(() => ({}));
const asked = new Set<string>();
let chain: Promise<unknown> = Promise.resolve();

/** Loudness for these takes. Takes from before it was kept are listened through once, one at a time, and remembered. */
export function useTakeLevels(recs: Recording[]) {
  const ids = recs.map((r) => r.id).join();
  useEffect(() => {
    for (const r of recs) {
      if (asked.has(r.id)) continue;
      asked.add(r.id);
      chain = chain.then(async () => {
        try {
          const db = await getDb();
          let levels = await repo.loadLevels(db, r.id);
          if (!levels) {
            const { samples, sampleRate } = await decodeStored(r.file);
            levels = levelsOf(samples, sampleRate);
            await repo.saveLevels(db, r.id, levels);
          }
          useLevels.setState({ [r.id]: levels });
        } catch (e) {
          console.warn('Could not read how loud a take is', e); // it is drawn as an even strip
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
}
