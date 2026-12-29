/** The one piano: what is held, what was last played, and what you are recording. Every screen shares it. */
import { create } from 'zustand';
import { allOff, noteOff, noteOn, setLiveInstrument, stopLoop, stopPhrase, warm } from '../../audio/live';
import type { PlayedNote } from '../../core/studio/loop';
import type { Macro } from '../../core/studio/progress';
import { T } from '../../core/studio/theory';
import { useSettings } from '../../store/settings';
import { useStudio } from '../../store/studio';

interface Making {
  /** null for a new one */
  id: string | null;
  notes: number[];
  name: string;
  at: number;
}
interface PianoState {
  open: boolean;
  /** lowest key shown (a C) */
  lo: number;
  /** key → how many fingers or macros hold it */
  held: Record<number, number>;
  /** the last notes heard together */
  last: number[];
  recording: boolean;
  take: PlayedNote[] | null;
  making: Making | null;
  /** shown lit without being played (a loop or a phrase) */
  glow: number[];
  /** an exercise takes over the keys: it hears each one, and may refuse it */
  listener: ((midi: number) => void) | null;
  /** which drawer is open above the keys */
  drawer: Drawer | null;
}
export type Drawer = 'chords' | 'sound' | 'keys' | 'record';
export const usePiano = create<PianoState>(() => ({ open: false, lo: 48, held: {}, last: [], recording: false, take: null, making: null, glow: [], listener: null, drawer: null }));

const down = new Map<string, number[]>();
let rec: { t0: number; ev: PlayedNote[]; open: Map<string, PlayedNote[]> } | null = null;
const clock = () => (typeof performance === 'undefined' ? Date.now() : performance.now()) / 1000;

export function scaleSet(): Set<number> {
  const { root, scale } = useSettings.getState().piano;
  const degs = T.scale(scale).degs;
  return new Set(T.notesOf(T.bestRoot(root, degs), degs).map((n) => T.pc(n)));
}

function begin(id: string, notes: number[]) {
  down.set(id, notes);
  usePiano.setState((s) => {
    const held = { ...s.held };
    for (const m of notes) held[m] = (held[m] ?? 0) + 1;
    return { held, last: Object.keys(held).map(Number) };
  });
  if (rec) {
    const now = clock();
    if (!rec.ev.length) rec.t0 = now;
    const ev = notes.map((m) => ({ m, t: now - rec!.t0, dur: 0.3 }));
    rec.ev.push(...ev);
    rec.open.set(id, ev);
  }
}
function finish(id: string) {
  const notes = down.get(id);
  if (!notes) return;
  down.delete(id);
  usePiano.setState((s) => {
    const held = { ...s.held };
    for (const m of notes) if (!(held[m] = (held[m] ?? 1) - 1)) delete held[m];
    return { held };
  });
  const ev = rec?.open.get(id);
  if (ev && rec) {
    for (const e of ev) e.dur = Math.max(0.08, clock() - rec.t0 - e.t);
    rec.open.delete(id);
  }
}

/** A finger lands on a key. */
export function keyDown(finger: string, midi: number) {
  if (midi < 21 || midi > 108) return;
  const st = usePiano.getState();
  setLiveInstrument(useSettings.getState().instrument);
  if (st.making) {
    const has = st.making.notes.includes(midi);
    usePiano.setState({ making: { ...st.making, notes: has ? st.making.notes.filter((m) => m !== midi) : [...st.making.notes, midi].sort((a, b) => a - b).slice(0, 24) } });
    if (!has) {
      noteOn('making', midi);
      setTimeout(() => noteOff('making'), 500);
    }
    return;
  }
  const { hold, lock } = useSettings.getState().piano;
  if (lock && !st.listener && !scaleSet().has(midi % 12)) return;
  if (hold && !st.listener) {
    // a held note has its own voice, and the same key lets it go
    const id = `hold${midi}`;
    if (down.has(id)) return void (noteOff(id), finish(id));
    noteOn(id, midi);
    return begin(id, [midi]);
  }
  keyUp(finger);
  noteOn(finger, midi);
  begin(finger, [midi]);
  st.listener?.(midi);
}
export function keyUp(finger: string) {
  noteOff(finger);
  finish(finger);
}

export const macroList = (m: Record<string, Macro>) => Object.entries(m).sort((a, b) => a[1].o - b[1].o || (a[0] < b[0] ? -1 : 1));

/** Macros have their own voices, so hold and scale notes never change them. */
export function macroDown(finger: string, id: string) {
  const m = useStudio.getState().s.macros[id];
  if (!m) return;
  macroUp(finger);
  setLiveInstrument(useSettings.getState().instrument);
  const vel = 0.8 * Math.min(1, 4 / m.n.length) ** 0.25;
  m.n.forEach((n) => noteOn(`${finger}:${n}`, n, { vel }));
  begin(finger, m.n);
}
export function macroUp(finger: string) {
  for (const n of down.get(finger) ?? []) noteOff(`${finger}:${n}`);
  finish(finger);
}

/** Let go of everything: closing the piano, leaving the page, or the app going away. */
export function releaseAll() {
  for (const id of [...down.keys()]) finish(id);
  allOff();
}

export function setHold(on: boolean) {
  setPiano({ hold: on });
  if (!on) for (const id of [...down.keys()]) if (id.startsWith('hold')) (noteOff(id), finish(id));
}
export const setPiano = (p: Partial<ReturnType<typeof useSettings.getState>['piano']>) => {
  const s = useSettings.getState();
  s.setLive({ piano: { ...s.piano, ...p } });
};

/** Show the keys from this C. */
export const showFrom = (lo: number) => usePiano.setState({ lo: Math.max(24, Math.min(84, Math.round(lo / 12) * 12)) });
export const shiftOctave = (d: number) => usePiano.setState((s) => ({ lo: Math.max(24, Math.min(84, s.lo + 12 * d)) }));

export function toggleRecording() {
  if (rec) {
    for (const id of [...rec.open.keys()]) for (const e of rec.open.get(id)!) e.dur = Math.max(0.08, clock() - rec.t0 - e.t);
    const ev = rec.ev;
    rec = null;
    usePiano.setState((s) => ({ recording: false, take: ev.length ? ev : s.take }));
  } else {
    rec = { t0: 0, ev: [], open: new Map() };
    usePiano.setState({ recording: true });
  }
}

export function openPiano() {
  // your own chords are one tap away as soon as there are any
  usePiano.setState((s) => ({ open: true, drawer: s.drawer ?? (Object.keys(useStudio.getState().s.macros).length ? 'chords' : null) }));
  const { lo } = usePiano.getState();
  warm(Array.from({ length: 13 }, (_, i) => lo + 12 + i), useSettings.getState().instrument);
}
export function closePiano() {
  if (rec) toggleRecording();
  releaseAll();
  stopLoop();
  stopPhrase();
  usePiano.setState({ open: false, making: null });
}
