/**
 * Band parts: one song in, a part for every chair out. Bass gets a line that walks into the next chord, lead
 * gets the note to land on over each chord and where there is room, keys get chords that hardly move, and so on.
 * Everything is worked out from the chords, the melody, the tempo and how strong each section is; no words are written.
 * A part is made of the same blocks as a lesson, so it is drawn, played and lit up by the same code.
 */
import { GROOVES, type Energy, type Feel } from '../band/grooves';
import type { Instrument } from '../audio/synth';
import { capoAdvice } from '../music/capoAdvice';
import { easiestFingering } from '../music/fingering';
import { chordPcs, keyName, keyPrefersFlats, midiName, mod12, noteName, parseChord, parseKey, relativeKey, scalePcs, type Chord, type Key } from '../music/theory';
import { headings } from '../song/repeats';
import type { BandPartId } from '../studio/band';
import type { Block } from '../studio/content';
import type { DrumName, Phrase, PhraseEvent } from '../studio/phrase';
import type { SharedSection, SharedSong } from '../share/code';

export type Chair = Exclude<BandPartId, 'together'>;
export interface PartsSong {
  song: SharedSong;
  feel: Feel;
  /** one per section */
  energy: Energy[];
}
export interface PartSection {
  name: string;
  bars: number;
  times: number;
  energy: Energy;
  blocks: Block[];
  /** the band without this player, once through, to play along to; and with them */
  without: Phrase;
  full: Phrase;
}
export interface Part {
  intro: Block[];
  sections: PartSection[];
}

/** where a chord sits: which bar, when in it and for how long, in quarter notes */
export interface Slot {
  name: string;
  chord: Chord;
  bar: number;
  at: number;
  len: number;
}

const pretty = (s: string) => s.replace(/#/g, '♯').replace(/([A-G])b/g, '$1♭');
const quarters = (s: SharedSong) => (s.timeSig[0] * 4) / s.timeSig[1];
const secs = (s: SharedSong) => 60 / Math.max(30, Math.min(300, s.bpm || 90));

/** A section's bars. Chords written only over the words count as a bar each. */
export function barsOf(s: SharedSection): { bars: string[][]; guessed: boolean } {
  if (s.bars.some((b) => b.length)) return { bars: s.bars, guessed: false };
  const over = s.lines.flatMap((l) => [...l.chords].sort((a, b) => a.syl - b.syl).map((c) => c.chord)).filter((c) => parseChord(c));
  return { bars: over.map((c) => [c]), guessed: over.length > 0 };
}
export const hasChords = (s: SharedSong) => s.sections.some((x) => barsOf(x).bars.length);

/** The shortest run of bars that, repeated, is the whole section: four bars played four times is learned as four. */
export function loopOf(bars: string[][]): string[][] {
  const key = bars.map((b) => b.join(' '));
  for (let n = 1; n <= bars.length / 2; n++) if (bars.length % n === 0 && key.every((k, i) => k === key[i % n])) return bars.slice(0, n);
  return bars;
}

export function slotsOf(bars: string[][], beats: number): Slot[] {
  return bars.flatMap((b, bar) => {
    // each chord starts on an eighth, so three chords in four beats still make a bar people can count
    const edge = (i: number) => (i === b.length ? beats : Math.round((i * beats * 2) / b.length) / 2);
    return b.flatMap((name, i) => {
      const chord = parseChord(name);
      return chord ? [{ name, chord, bar, at: edge(i), len: edge(i + 1) - edge(i) }] : [];
    });
  });
}

/** The key that holds most of the chords, when the song doesn't say. */
export function guessKey(chords: Chord[]): Key | null {
  if (!chords.length) return null;
  let best: { k: Key; score: number } | null = null;
  for (const mode of ['major', 'minor'] as const)
    for (let tonic = 0; tonic < 12; tonic++) {
      const k = { tonic, mode };
      const inKey = scalePcs(k);
      let score = 0;
      for (const c of chords) for (const p of chordPcs(c)) score += inKey.includes(p) ? 1 : -2;
      const home = (c: Chord) => c.root === tonic && c.quality.intervals.includes(mode === 'minor' ? 3 : 4);
      score += (home(chords[0]) ? 3 : 0) + (home(chords[chords.length - 1]) ? 1.5 : 0);
      if (!best || score > best.score) best = { k, score };
    }
  return best!.k;
}

const LENGTHS: [number, string][] = [[4, 'w'], [3, 'hd'], [2, 'h'], [1.5, 'qd'], [1, 'q'], [0.75, 'ed'], [0.5, 'e'], [0.25, 's']];
/** `what` for `len` quarter notes; what no single note value covers is left silent */
function put(what: string, len: number, label = ''): string {
  let left = len;
  const out: string[] = [];
  for (const [n, d] of LENGTHS)
    while (left >= n - 1e-6) {
      out.push(`${out.length ? 'r' : what}:${d}${!out.length && label ? `=${pretty(label).replace(/\s/g, '_')}` : ''}`);
      left -= n;
    }
  return out.join(' ');
}
/** tokens per bar → "… | …", with silence where a bar has no chord */
const tabOf = (bars: string[][], cells: { bar: number; text: string }[], beats: number) => bars.map((_, i) => cells.filter((c) => c.bar === i).map((c) => c.text).join(' ') || put('r', beats)).join(' | ');

export interface PlayedNote {
  bar: number;
  /** quarter notes from the start of the bar */
  at: number;
  len: number;
  midi: number;
}

// ------------------------------------------------------------------ bass

const lowRoot = (c: Chord) => 28 + mod12((c.bass ?? c.root) - 4);
function fifthOf(c: Chord): number {
  const up = c.quality.intervals.includes(7) ? 7 : c.quality.intervals.includes(6) ? 6 : c.quality.intervals.includes(8) ? 8 : 7;
  return 28 + mod12(c.root + up - 4);
}
/** The fifth nearest above the root, low on the neck. */
const near = (from: number, to: number) => (to < from ? to + 12 : to);

/** Roots on the chord changes, then a half step into the next root. Low: held. High: eighths. */
export function bassPart(slots: Slot[], energy: Energy): PlayedNote[] {
  return slots.flatMap((s, i) => {
    const root = lowRoot(s.chord);
    const next = lowRoot(slots[(i + 1) % slots.length].chord);
    const fifth = near(root, fifthOf(s.chord));
    // walk in from the side it is coming from; nothing to walk to when the chord stays
    const into = next === root ? fifth : next > root ? Math.max(28, next - 1) : next + 1;
    const lead = into === root ? fifth : into;
    const n = (at: number, len: number, midi: number): PlayedNote => ({ bar: s.bar, at: s.at + at, len, midi });
    if (energy === 'low' || s.len < 1) return [n(0, s.len, root)];
    if (energy === 'mid') {
      if (s.len < 2) return [n(0, s.len, root)];
      if (s.len < 3) return [n(0, s.len - 0.5, root), n(s.len - 0.5, 0.5, lead)];
      return [n(0, 1.5, root), n(1.5, s.len - 2.5, root), n(s.len - 1, 0.5, fifth), n(s.len - 0.5, 0.5, lead)];
    }
    const eighths = Math.round(s.len * 2);
    return Array.from({ length: eighths }, (_, k) => n(k / 2, 0.5, k === eighths - 1 && eighths > 2 ? lead : k === eighths - 2 && eighths > 4 ? fifth : root));
  });
}
const BASS_OPEN = [43, 38, 33, 28];
/** open position: the thinnest string that has the note in the first frets */
export function bassFret(midi: number): string {
  const s = BASS_OPEN.findIndex((o) => o <= midi);
  return `${s + 1}/${midi - BASS_OPEN[s]}`;
}

// ------------------------------------------------------------------ lead

/** One note to land on over each chord: its 3rd or 7th, whichever is nearest the last one. */
export function aimNotes(slots: Slot[]): number[] {
  let at = 64;
  return slots.map((s, i) => {
    const iv = s.chord.quality.intervals;
    const telling = iv.filter((x) => x === 3 || x === 4 || x === 10 || x === 11);
    const pick = (telling.length ? telling : iv.filter((x) => x % 12 !== 0)).map((x) => mod12(s.chord.root + x));
    const options = (pick.length ? pick : [s.chord.root]).flatMap((p) => [60 + p, 48 + p, 72 + p]).filter((m) => m >= 60 && m <= 74);
    // the first is a 3rd, so the chord is clear from the start
    at = i || telling.length < 1 ? options.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a)) : options.filter((m) => mod12(m - s.chord.root) === mod12(telling[0])).reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a));
    return at;
  });
}
const leadFret = (m: number) => (m >= 67 ? `1/${m - 64}` : `2/${m - 59}`);

/** The bars where the tune leaves room (one note or none starts), counted from 1; null when no tune is drawn. */
export function roomToPlay(s: SharedSection, bars: number, steps: number): number[] | null {
  if (!s.melody.length) return null;
  return Array.from({ length: bars }, (_, b) => b).filter((b) => s.melody.filter((n) => n.start >= b * steps && n.start < (b + 1) * steps).length < 2).map((b) => b + 1);
}

// ------------------------------------------------------------------ keys, singers, sound

/** Right-hand chords that move as little as they can, around middle C. The bass player has the root. */
export function keysPart(slots: Slot[]): number[][] {
  let last = [60, 64, 67];
  return slots.map((s) => {
    const all = [...new Set(s.chord.quality.intervals.map((x) => mod12(s.chord.root + x)))];
    const pcs = all.length > 3 ? all.filter((p) => p !== s.chord.root).slice(0, 4) : all;
    let best: number[] | null = null;
    let cost = Infinity;
    // every way of stacking them within reach of one hand
    for (let low = 53; low <= 67; low++) {
      if (!pcs.includes(mod12(low))) continue;
      const v = pcs.map((p) => low + mod12(p - low)).sort((a, b) => a - b);
      const mid = v.reduce((a, b) => a + b, 0) / v.length;
      const c = v.reduce((a, m) => a + Math.min(...last.map((l) => Math.abs(l - m))), 0) + Math.abs(v[v.length - 1] - last[last.length - 1]) + Math.abs(mid - 63) * 0.3;
      if (c < cost) (cost = c), (best = v);
    }
    last = best!;
    return best!;
  });
}

/** A third above in the key, moved to the nearest chord note when that would rub against the chord. */
export function harmonyAbove(midi: number, key: Key, chord: Chord | null): number {
  const scale = scalePcs(key);
  const above = [1, 2, 3, 4, 5, 6, 7].map((x) => midi + x).filter((m) => scale.includes(mod12(m)));
  const third = above.find((m) => m - midi >= 3) ?? midi + 4;
  if (!chord) return third;
  const tones = chordPcs(chord);
  if (tones.includes(mod12(third))) return third;
  // only a note the chord itself is singing needs its harmony in the chord too
  if (!tones.includes(mod12(midi))) return third;
  return [5, 4, 6, 3, 7, 8, 9].map((x) => midi + x).find((m) => tones.includes(mod12(m))) ?? third;
}

/** Notes of the key that sit well over the whole section, the best first: [pitch class, how many chords have it]. */
export function dronesFor(slots: Slot[], key: Key): [number, number][] {
  return scalePcs(key)
    .map((p): [number, number, number] => {
      const has = slots.filter((s) => chordPcs(s.chord).includes(p)).length;
      // a half step above a chord note is the one that hurts
      const rubs = slots.filter((s) => !chordPcs(s.chord).includes(p) && chordPcs(s.chord).includes(mod12(p - 1))).length;
      return [p, has, has - rubs * 1.5 + (p === key.tonic ? 0.2 : 0) + (p === mod12(key.tonic + 7) ? 0.1 : 0)];
    })
    .sort((a, b) => b[2] - a[2])
    .slice(0, 2)
    .map(([p, n]) => [p, n]);
}

// ------------------------------------------------------------------ drums

type Rows = Partial<Record<DrumName, string>>;
/** One bar of the song's feel as a grid. Six- and twelve-eight get their own, felt in threes. */
export function grooveFor(ps: PartsSong, energy: Energy): { rows: Rows; steps: number; per: number } {
  const [beats, unit] = ps.song.timeSig;
  if (unit === 8 && beats % 3 === 0) {
    const six = (s: string) => s.repeat(Math.ceil(beats / 6)).slice(0, beats * 2);
    return { rows: { hat: six(energy === 'low' ? 'x.....x.....' : 'x.o.o.x.o.o.'), ...(energy !== 'low' && { snare: six('......X.....') }), kick: six(energy === 'high' ? 'X.........x.' : 'X...........') }, steps: beats * 2, per: 2 };
  }
  const steps = Math.max(1, Math.round(quarters(ps.song) * 4));
  const g = GROOVES[ps.feel][energy];
  const rows: Rows = {};
  for (const k of ['open', 'hat', 'snare', 'kick'] as const) {
    const r = Array.from({ length: steps }, (_, i) => (g[k][i % 16] > 0.8 ? (k === 'snare' || k === 'kick' ? 'X' : 'x') : g[k][i % 16] > 0 ? 'o' : '.')).join('');
    if (/[Xxo]/.test(r)) rows[k] = r;
  }
  return { rows, steps, per: 4 };
}

// ------------------------------------------------------------------ the parts

const SAY: Record<Chair, Record<Energy, string>> = {
  sfx: { low: 'You set the place. One held sound, swelled in slowly, and nothing on the beat.', mid: 'Under the voice: quiet, wide, no attack. Let the delay do the moving.', high: 'Now fill the top: bright, wide and long. Stop dead when the section ends.' },
  lead: { low: 'Stay out, or play one note and let it ring.', mid: 'Answer the singer, never talk over them. Two or three notes at a time.', high: 'Hold the aim notes high and loud, or repeat one short hook. No runs under the words.' },
  rhythm: { low: 'One strum for each chord, and let it ring. Or pick the strings one at a time.', mid: 'Down, down-up, up, down-up. Thick strings on 1 and 3, thin strings on 2 and 4.', high: 'Eighth notes, mostly down. All the strings on 1, and hit harder instead of faster.' },
  keys: { low: 'Right hand only, one chord at a time, held.', mid: 'Hold the chords and touch them again in the gaps of the tune.', high: 'Add the left hand in octaves and push the chord on every beat.' },
  drums: { low: 'Leave space. Someone should wonder when you will come in.', mid: 'The groove, and nothing on top of it.', high: 'Crash on 1, open up, and keep the kick with the bass.' },
  bass: { low: 'Long notes. Let each one last right up to the next.', mid: 'Land with the kick and let the snare through. The last note walks you into the next chord.', high: 'Eighths, all the same loudness. The last two of each chord point at the next.' },
  vocals: { low: 'Close to the mic, nearly talking.', mid: 'Tell it. Save the volume.', high: 'Open the vowels and let the long notes go. This is where the harmony comes in.' },
};
const LEVEL: Record<Energy, string> = { low: 'quiet', mid: 'medium', high: 'big' };
const chunks = <X,>(xs: X[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const uniqueBy = <X,>(xs: X[], k: (x: X) => string) => xs.filter((x, i) => xs.findIndex((y) => k(y) === k(x)) === i);

interface Ctx {
  ps: PartsSong;
  key: Key | null;
  beats: number;
  sec: number;
  flats: boolean;
}

function band(c: Ctx, bars: string[][], energy: Energy, slots: Slot[], leave: Chair | null, extra: Phrase = []): Phrase {
  const ev: Phrase = [];
  const at = (bar: number, q: number) => (bar * c.beats + q) * c.sec;
  const add = (as: Instrument | 'bass', t: number, m: number[], len: number, vel: number, strum = 0) => ev.push({ t, m, dur: len * c.sec * 0.98, vel, strum, as });
  if (leave !== 'drums') {
    const g = grooveFor(c.ps, energy);
    const cell = (c.beats / g.steps) * c.sec;
    bars.forEach((_, b) => {
      for (const [k, r] of Object.entries(g.rows)) for (let i = 0; i < r.length; i++) if (r[i] !== '.') ev.push({ t: at(b, 0) + i * cell, drum: k as DrumName, vel: (r[i] === 'X' ? 0.9 : r[i] === 'x' ? 0.6 : 0.3) * (k === 'hat' || k === 'open' ? 0.6 : 1) });
    });
  } else for (let i = 0; i < bars.length * c.beats; i++) ev.push({ t: i * c.sec, drum: i % c.beats ? 'tick' : 'tick1', vel: 0.4 });
  if (leave !== 'bass') for (const n of bassPart(slots, energy)) add('bass', at(n.bar, n.at), [n.midi], n.len, 0.8);
  const right = keysPart(slots);
  slots.forEach((s, i) => {
    if (leave !== 'keys') add('epiano', at(s.bar, s.at), right[i], s.len, 0.5);
    if (leave !== 'rhythm' && (energy !== 'low' || leave === 'keys')) for (let q = 0; q < s.len - 0.2; q += energy === 'high' ? 0.5 : 1) add('acoustic', at(s.bar, s.at + q), right[i].map((m) => m - (m > 64 ? 12 : 0)).sort((a, b) => a - b), Math.min(1, s.len - q), q % 2 ? 0.42 : 0.52, 0.012);
  });
  return [...ev, ...extra].sort((a, b) => a.t - b.t);
}

export function partFor(ps: PartsSong, chair: Chair): Part {
  const { song } = ps;
  const beats = quarters(song);
  const sec = secs(song);
  const names = headings(song.sections);
  const every = song.sections.flatMap((s) => slotsOf(barsOf(s).bars, beats).map((x) => x.chord));
  const key = parseKey(song.key) ?? guessKey(every);
  const flats = key ? keyPrefersFlats(key) : every.some((x) => x.rootName.includes('b'));
  const c: Ctx = { ps, key, beats, sec, flats };
  const say = (pc: number) => pretty(noteName(pc, flats));
  const intro: Block[] = [];
  const total = song.sections.reduce((n, s) => n + barsOf(s).bars.length * s.repeats, 0);

  // ---- once, at the top
  if (chair === 'lead' && key) {
    const minor = key.mode === 'minor' ? key : relativeKey(key);
    const f = mod12(minor.tonic - 4);
    intro.push(`Your notes: <b>${scalePcs(key).map(say).join(' ')}</b>. Your home on the neck is the ${say(minor.tonic)} minor pentatonic box, first finger at fret ${f || '0 (or 12)'}.`);
    intro.push({ tab: [[6, 0, 3], [5, 0, 2], [4, 0, 2], [3, 0, 2], [2, 0, 3], [1, 0, 3]].map(([s, a, b]) => `${s}/${f + a} ${s}/${f + b}`).reduce((x, y, i) => x + (i === 3 ? ' | ' : ' ') + y), step: 0.4, cap: 'The box, low to high.' });
  }
  if (chair === 'sfx') {
    const ms = (q: number) => `${Math.round(sec * q * 1000)} ms`;
    intro.push(`Set your delay to the song (${song.bpm} bpm):`, { table: [['Repeat', 'Time', 'Good for'], ['Quarter', ms(1), 'Calm, wide'], ['Dotted eighth', ms(0.75), 'Moving, U2 and Radiohead'], ['Eighth', ms(0.5), 'Busy, close'], ['Half', ms(2), 'Ghostly']] });
  }
  if (chair === 'rhythm') {
    const seq = song.sections.flatMap((s) => loopOf(barsOf(s).bars).flat()).filter((x) => parseChord(x));
    if (seq.length) {
      if (song.capo) intro.push(`Capo at fret ${song.capo}. The shapes below count from the capo.`);
      const other = capoAdvice(seq.slice(0, 40)).find((o) => Math.abs(o.capo - song.capo) >= 3);
      if (other) {
        const shapes = uniqueBy(seq.map((name, i) => ({ name, shape: other.shapes[i] })).filter((x) => x.shape), (x) => x.name).slice(0, 8);
        intro.push(`<b>Two guitars?</b> One plays the shapes below. The other ${other.capo ? `puts a capo at fret ${other.capo}` : 'plays without a capo'} and plays ${shapes.map((x) => `${pretty(x.shape)} for ${pretty(x.name)}`).join(', ')}. Same chords, different strings, twice the size.`);
      }
    }
  }
  if (chair === 'drums') intro.push('The song, in bars:', { table: [['Part', 'Bars', 'How big'], ...song.sections.map((s, i) => [names[i], String(barsOf(s).bars.length || '–'), LEVEL[ps.energy[i]]])] });
  if (chair === 'vocals') {
    const all = song.sections.flatMap((s) => s.melody.map((n) => n.pitch));
    if (all.length) intro.push(`The tune goes from <b>${pretty(midiName(Math.min(...all), flats))}</b> up to <b>${pretty(midiName(Math.max(...all), flats))}</b>.`);
  }
  if (chair === 'keys' && key) intro.push(`Black keys in this song: <b>${scalePcs(key).filter((p) => [1, 3, 6, 8, 10].includes(p)).map(say).join(' ') || 'none'}</b>.`);
  if (chair === 'bass' && total) intro.push('Learn the roots first. Everything between them is a way of getting to the next one.');

  // ---- section by section
  const sections = song.sections.map((s, i): PartSection => {
    const energy = ps.energy[i] ?? 'mid';
    const { bars, guessed } = barsOf(s);
    const loop = loopOf(bars);
    const slots = slotsOf(loop, beats);
    const round = loop.length ? bars.length / loop.length : 0;
    const names4 = slots.map((x) => pretty(x.name));
    const blocks: Block[] = [SAY[chair][energy]];
    const b = blocks;
    const around = round > 1 ? `These ${loop.length === 1 ? 'chords' : `${loop.length} bars`}, ${round} times.` : '';
    const barSteps = beats * 4;
    const own: Phrase = [];
    const t = (bar: number, q: number) => (bar * beats + q) * sec;

    if (slots.length) {
      if (chair === 'bass') {
        const line = bassPart(slots, energy);
        const cells = line.map((n) => ({ bar: n.bar, text: put(bassFret(n.midi), n.len, slots.find((x) => x.bar === n.bar && Math.abs(x.at - n.at) < 1e-6)?.name) }));
        b.push({ tab: tabOf(loop, cells, beats), on: 'bass', step: sec, cap: around });
      }
      if (chair === 'lead') {
        const aim = aimNotes(slots);
        b.push({ tab: tabOf(loop, slots.map((x, k) => ({ bar: x.bar, text: put(leadFret(aim[k]), x.len, noteName(aim[k], flats)) })), beats), step: sec, cap: `Land on these: ${slots.slice(0, 8).map((x, k) => `${say(aim[k])} over ${pretty(x.name)}`).join(', ')}${slots.length > 8 ? '…' : ''}. ${around}`.trim() });
        slots.forEach((x, k) => own.push({ t: t(x.bar, x.at), m: [aim[k]], dur: x.len * sec, vel: 0.7, as: 'electric' }));
        const room = roomToPlay(s, bars.length, barSteps);
        b.push(room === null ? 'Room for you: the last bar of every four, when a line has ended.' : room.length ? `The singer leaves room in bar${room.length > 1 ? 's' : ''} <b>${room.join(', ')}</b>. That’s yours.` : 'The singer hardly stops here. Leave it to them.');
      }
      if (chair === 'rhythm') {
        const shapes = easiestFingering(slots.map((x) => x.name), { capo: song.capo, loop: true });
        if (shapes.length === slots.length) {
          const one = (k: number) => shapes[k].shape.frets.map((f, st) => (f < 0 ? '' : `${6 - st}/${f}`)).filter(Boolean).join('+');
          b.push({ tab: tabOf(loop, slots.map((x, k) => ({ bar: x.bar, text: put(one(k), x.len, x.name) })), beats), step: sec, ...(song.capo && { capo: song.capo }), cap: around || 'Picked so your hand moves as little as possible.' });
        }
      }
      if (chair === 'keys') {
        const right = keysPart(slots);
        const nm = (m: number) => pretty(noteName(m, flats));
        b.push({ table: [['Chord', 'Left', 'Right, low to high'], ...uniqueBy(slots.map((x, k) => [names4[k], say(x.chord.bass ?? x.chord.root), right[k].map(nm).join(' ')]), (r) => r.join())] });
        // the shared notes are what makes it sound like one player and not four chords
        const kept = right.slice(1).filter((v, k) => v.some((m) => right[k].includes(m))).length;
        b.push({ hear: chunks(slots, 8).map((_, k, all): [string, string, number] => [all.length > 1 ? `Hear it, part ${k + 1}` : 'Hear it', slots.slice(k * 8, k * 8 + 8).map((x, j) => [36 + mod12(x.chord.bass ?? x.chord.root), ...right[k * 8 + j]].map((m) => midiName(m, flats)).join('+')).join(' '), 1]) });
        if (kept) b.push(`${kept === right.length - 1 ? 'Every change keeps' : 'Most changes keep'} at least one finger where it was. ${around}`.trim());
        else if (around) b.push(around);
      }
      if (chair === 'sfx' && key) {
        const [a, z] = dronesFor(slots, key);
        const fits = (n: number) => (n === slots.length ? 'in every chord' : `in ${n} of ${slots.length} chords`);
        b.push(`Hold <b>${say(a[0])}</b> (${fits(a[1])}), or <b>${say(z[0])}</b> (${fits(z[1])}). They can ring through all of it. ${around}`.trim());
        const m = 60 + a[0];
        b.push({ hear: [[`${say(a[0])} over the chords`, slots.slice(0, 8).map((x) => [36 + mod12(x.chord.bass ?? x.chord.root), ...keysPart([x])[0], m + 12].map((y) => midiName(y, flats)).join('+')).join(' '), 1]] });
        own.push({ t: 0, m: [m], dur: loop.length * beats * sec, vel: 0.55, as: 'strings' });
      }
      if (chair === 'drums') {
        const g = grooveFor(ps, energy);
        b.push({ groove: g.rows, row: g.steps, per: g.per, step: (beats / g.steps) * sec, loop: 2, cap: `${bars.length} bar${bars.length === 1 ? '' : 's'}. ${i + 1 < song.sections.length ? `Bar ${bars.length} leads into ${names[i + 1]}${(ps.energy[i + 1] ?? 'mid') === 'high' ? ': a short fill, then crash' : ': no fill needed'}.` : 'Last hit together with everyone.'}` });
      }
      if (chair === 'vocals') {
        const first = [...s.melody].sort((x, y) => x.start - y.start)[0];
        const c0 = slots[0];
        const tones = chordPcs({ ...c0.chord, bass: null });
        const where = ['the root', 'the 2nd', 'the 2nd', 'the 3rd', 'the 3rd', 'the 4th', 'the flat 5th', 'the 5th', 'the 6th', 'the 6th', 'the 7th', 'the 7th'];
        b.push(first ? `First note: <b>${pretty(midiName(first.pitch, flats))}</b>, ${where[mod12(first.pitch - c0.chord.root)]} of ${names4[0]}.` : `Your first chord is ${names4[0]}. Its notes are <b>${tones.map(say).join(' ')}</b>: start on one of those.`);
      }
    } else blocks.push(chair === 'vocals' ? 'No chords here yet.' : 'No chords are written here yet. Ask what happens, or leave it empty.');
    if (guessed && chair !== 'vocals') b.push('The chords come from above the words, one bar each. Check the counting together.');
    if (chair === 'vocals' && s.melody.length) {
      const step = sec / 4;
      const chordAt = (st: number) => {
        const all = slotsOf(bars, beats);
        return all.filter((x) => x.bar * barSteps + x.at * 4 <= st).pop()?.chord ?? null;
      };
      for (const n of s.melody) {
        own.push({ t: n.start * step, m: [n.pitch], dur: n.length * step, vel: 0.75, as: 'piano' });
        if (energy === 'high' && key) own.push({ t: n.start * step, m: [harmonyAbove(n.pitch, key, chordAt(n.start))], dur: n.length * step, vel: 0.5, as: 'strings' });
      }
      if (energy === 'high' && key) b.push('Press “Hear everyone” for the tune, with a harmony above it on strings for whoever sings second.');
    }
    if (chair === 'vocals') {
      const words = s.lines.map((l) => l.text.trim()).filter(Boolean);
      if (words.length) b.push(words.join('\n'));
    }
    // singers follow the whole section, everyone else one time round
    const over = chair === 'vocals' && s.melody.length ? bars : loop;
    const overSlots = over === loop ? slots : slotsOf(bars, beats);
    const without = slots.length ? band(c, over, energy, overSlots, chair) : [];
    const full = slots.length ? band(c, over, energy, overSlots, null, own) : [];
    return { name: names[i], bars: bars.length, times: s.repeats, energy, blocks, without, full };
  });
  return { intro, sections };
}

/** How long a run of events is, in seconds. */
export const lengthOf = (p: PhraseEvent[]) => p.reduce((n, e) => Math.max(n, e.t + (e.dur ?? 0)), 0);
export const keyLine = (ps: PartsSong) => {
  const k = parseKey(ps.song.key);
  return [k && pretty(keyName(k, true)), `${ps.song.bpm} bpm`, ps.song.timeSig.join('/')].filter(Boolean).join(' · ');
};
