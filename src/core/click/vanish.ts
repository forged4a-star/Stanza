/**
 * The vanishing click: two bars of click, then nothing, and you keep playing. When it comes back you hear
 * whether you kept time. Hold it and the silence doubles. Lose it and you get the same silence again.
 *
 * Nothing here needs to know how late the phone hears you: the bars with a click show how far off you
 * normally land, and only the change from that counts.
 */
export const CLICK_BARS = 2;
export const LONGEST = 16;

export interface Stage {
  /** the beat it starts on, counted from the first click */
  from: number;
  silent: number;
}
export interface Round {
  silent: number;
  /** ms by the end of the silence: above 0 is late (dragging), below is early (rushing); null when nothing was heard */
  drift: number | null;
  /** the speed you had moved to */
  bpm: number | null;
  held: boolean;
}

export const beatsIn = (s: Stage, beats: number) => (CLICK_BARS + s.silent) * beats;
export const clicksOn = (s: Stage, beat: number, beats: number) => beat >= s.from && beat < s.from + CLICK_BARS * beats;

/** How far off still counts as in time: a tenth of a beat, but never tighter than hands and phones are. */
export const allowed = (bpm: number) => Math.max(40, Math.min(90, (60000 / bpm) * 0.1));

const median = (x: number[]) => {
  const s = [...x].sort((a, b) => a - b);
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null;
};

/**
 * Pairs each hit with a beat and says how far off it is, in beats. Someone drifting for sixteen bars can end up
 * a whole beat away, so each hit is measured against where the last ones were heading, not against the clock.
 */
export function follow(hits: number[], spb: number, half = false): { beat: number; off: number }[] {
  const out: { beat: number; off: number }[] = [];
  const grid = half ? 0.5 : 1;
  let lean: number | null = null;
  for (const h of hits) {
    const x = h / spb;
    const beat: number = Math.round((x - (lean ?? 0)) / grid) * grid;
    const off = x - beat;
    // too far from everything: a stray knock, a ghost note, a triplet
    if (lean !== null && Math.abs(off - lean) > grid * 0.3) continue;
    out.push({ beat, off });
    lean = off;
  }
  return out;
}

/** One silence, judged. `hits` are seconds from the first click; `half` when they may fall between beats. */
export function judge(hits: number[], stages: Stage[], k: number, { bpm, beats, half = false }: { bpm: number; beats: number; half?: boolean }): Round {
  const spb = 60 / bpm;
  const s = stages[k];
  const quiet = s.from + CLICK_BARS * beats;
  const end = quiet + s.silent * beats;
  // the second bar with a click is where you had settled: the first may still be you finding your way back
  const got = follow(hits.filter((h) => h / spb > s.from + beats - 0.5 && h / spb < end - 0.25), spb, half);
  const settled = got.filter((g) => g.beat < quiet).map((g) => g.off);
  const base = settled.length >= 2 ? median(settled) : null;
  const tail = got.filter((g) => g.beat >= end - beats && g.beat >= quiet);
  if (base === null || tail.length < 2) return { silent: s.silent, drift: null, bpm: null, held: false };
  const drift = (median(tail.map((g) => g.off))! - base) * spb * 1000;
  const over = (median(tail.map((g) => g.beat))! - quiet) * spb * 1000;
  return { silent: s.silent, drift: Math.round(drift), bpm: Math.round(((bpm * over) / (over + drift)) * 10) / 10, held: Math.abs(drift) <= allowed(bpm) };
}

/** What comes after a round: twice the silence, the same again, or null when it is over. */
export function nextSilence(rounds: Round[]): number | null {
  const last = rounds[rounds.length - 1];
  if (!last) return 1;
  if (last.held) return last.silent >= LONGEST ? null : last.silent * 2;
  const misses = rounds.filter((r) => r.silent === last.silent && !r.held).length;
  return misses >= 2 ? null : last.silent;
}

export const best = (rounds: Round[]) => rounds.reduce((n, r) => (r.held ? Math.max(n, r.silent) : n), 0);

export function say(r: Round, bpm: number): string {
  if (r.drift === null) return 'I didn’t hear you in the silence.';
  const ms = Math.abs(r.drift);
  if (ms <= 12) return 'Dead on.';
  const way = r.drift < 0 ? 'early' : 'late';
  if (r.held) return `Held it. ${ms} ms ${way}, too little to hear.`;
  return `${ms} ms ${way}: you ${r.drift < 0 ? 'sped up' : 'slowed down'} from ${bpm} to about ${Math.round(r.bpm!)}.`;
}

/** What to do about it, from every round together. */
export function advice(rounds: Round[]): string {
  const off = rounds.filter((r) => r.drift !== null && !r.held);
  if (!rounds.some((r) => r.drift !== null)) return 'Nothing was heard. Play a little louder, or tap the pad.';
  if (!off.length) return 'You keep better time than most people alone. Try it slower: slow is harder.';
  const early = off.filter((r) => r.drift! < 0).length;
  if (early > off.length / 2) return 'You rush when nobody is counting. Feel the eighths between the beats and don’t let the next one start until they have passed.';
  if (early < off.length / 2) return 'You drag when nobody is counting. Usually it is a hard bar that costs a little each time. Play something simpler and keep your foot going.';
  return 'You go both ways, so it is not a habit, only attention. Count out loud through the silence.';
}

/** Hears hits in the microphone as they come: a jump in loudness, mostly in the highs, that isn't an echo of the last. */
export class Hits {
  private slow = 0;
  private fast = 0;
  private before = 0;
  private n = 0;
  private last = -1;
  private sum = 0;
  private k = 0;
  constructor(private sr: number) {}
  /** seconds since the first sample, one for each new hit */
  push(x: Float32Array): number[] {
    const hop = Math.round(this.sr * 0.004);
    const out: number[] = [];
    for (let i = 0; i < x.length; i++) {
      // the difference between neighbours favours the attack over the ring
      const d = x[i] - this.before;
      this.before = x[i];
      this.sum += d * d;
      if (++this.k < hop) continue;
      const e = Math.sqrt(this.sum / hop);
      this.sum = 0;
      this.k = 0;
      this.fast = Math.max(e, this.fast * 0.6);
      const t = (this.n * hop) / this.sr;
      if (this.n++ > 25 && e > this.slow * 3.2 + 0.0012 && t - this.last > 0.11) {
        out.push(t);
        this.last = t;
      }
      this.slow += (this.fast - this.slow) * (this.fast > this.slow ? 0.12 : 0.03);
    }
    return out;
  }
}
