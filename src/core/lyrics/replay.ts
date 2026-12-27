/**
 * Writing replay: the lyrics of a song as a series of changes over time, and
 * the machinery to play them back. Long pauses are squeezed so hours of
 * writing replay in under a minute, and text that was added is revealed
 * letter by letter.
 */
import { sectionDisplayNames, type SectionKind, type SongDoc } from '../model';
import { humanSteps, type Caret } from './human';

export interface LyricSection {
  id: string;
  kind: SectionKind;
  label: string;
  lines: string[];
}
export interface LyricState {
  title: string;
  sections: LyricSection[];
}

export interface StructSection {
  id: string;
  kind: SectionKind;
  label: string;
}

export type EditEvent = { at: number } & (
  | { kind: 'base'; state: LyricState }
  | { kind: 'sec'; id: string; text: string }
  | { kind: 'struct'; sections: StructSection[] }
  | { kind: 'title'; title: string }
  /** play what was pasted between these two times as if it had been typed; the real history is left as it is */
  | { kind: 'human'; from: number; to: number }
);

export const lyricStateOf = (doc: Pick<SongDoc, 'song' | 'sections'>): LyricState => ({
  title: doc.song.title,
  sections: doc.sections.map((s) => ({ id: s.id, kind: s.kind, label: s.label, lines: s.lines.map((l) => l.text) })),
});

export const emptyState = (): LyricState => ({ title: '', sections: [] });

export function applyEvent(state: LyricState, e: EditEvent): LyricState {
  switch (e.kind) {
    case 'base':
      return e.state;
    case 'human':
      return state;
    case 'title':
      return { ...state, title: e.title };
    case 'sec': {
      const lines = e.text.split('\n');
      const known = state.sections.some((s) => s.id === e.id);
      // text for a section we have not been told about yet gets a place at the end
      if (!known) return { ...state, sections: [...state.sections, { id: e.id, kind: 'verse', label: '', lines }] };
      return { ...state, sections: state.sections.map((s) => (s.id === e.id ? { ...s, lines } : s)) };
    }
    case 'struct': {
      const byId = new Map(state.sections.map((s) => [s.id, s]));
      return { ...state, sections: e.sections.map((s) => ({ id: s.id, kind: s.kind, label: s.label, lines: byId.get(s.id)?.lines ?? [''] })) };
    }
  }
}

/** The state after the first `n` events. */
export function stateAfter(events: EditEvent[], n: number): LyricState {
  let s = emptyState();
  for (let i = 0; i < Math.min(n, events.length); i++) s = applyEvent(s, events[i]);
  return s;
}

/** Lyric text as one string per section, in order, for display and comparison. */
export const textOf = (s: LyricSection) => s.lines.join('\n');

export interface Frame {
  /** when this state appears in the replay, in milliseconds from the start */
  at: number;
  /** when it was really written */
  wall: number;
  state: LyricState;
  /** where the writing is happening */
  caret?: Caret | null;
  /** one step of the typing made up for a paste */
  human?: boolean;
  /** more words than anyone types between two saves: they were pasted, or here before the history began */
  pasted?: boolean;
}

export interface Timeline {
  frames: Frame[];
  /** replay length at normal speed, ms */
  duration: number;
  /** from the first to the last change, ms */
  realSpan: number;
  /** how long one letter takes this writer, ms */
  pace: number;
}

/** 36 words a minute: the average of 37,370 people on their phones (Palin et al., 2019). */
const USUAL_PACE = 60000 / (36.2 * 5);
/** Changes are saved at most 4 seconds apart, so a bigger step than this was not typed. */
export const PASTE_CHARS = 45;
/** One paste touches several sections at the same moment. */
const SAME_MOMENT = 250;

/** What differs between two texts: they share `pre` letters at the start and `suf` at the end. */
export function middle(a: string, b: string): { pre: number; suf: number; gone: number; added: number } {
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  return { pre, suf, gone: a.length - pre - suf, added: b.length - pre - suf };
}

/** Letters that were not there before. A section that only moved adds nothing. */
export function lettersAdded(from: LyricState, to: LyricState): number {
  const old = new Map(from.sections.map((s) => [s.id, textOf(s)]));
  return to.sections.reduce((n, s) => n + middle(old.get(s.id) ?? '', textOf(s)).added, 0);
}

/** The writer's own typing speed, from the steps they really typed; the usual one until there are enough of them. */
function paceOf(steps: { gap: number; added: number }[]): number {
  const each = steps.filter((x) => x.gap >= 300 && x.gap <= 4500 && x.added >= 3 && x.added < PASTE_CHARS).map((x) => x.gap / x.added);
  if (each.length < 4) return USUAL_PACE;
  each.sort((a, b) => a - b);
  return Math.max(90, Math.min(450, each[each.length >> 1]));
}

/**
 * Lay the events out in replay time. Gaps shorter than `idleCap` play at their
 * real length; longer ones (a coffee break, a night's sleep) take `idleCap`.
 *
 * A paste inside a 'human' stretch is typed out instead, at the writer's own
 * speed. It fills only the pause before that paste: every change that was really
 * made keeps its place and its time.
 */
export function buildTimeline(events: EditEvent[], opts: { idleCap?: number } = {}): Timeline {
  const cap = opts.idleCap ?? 1500;
  const spans = events.filter((e) => e.kind === 'human') as { from: number; to: number }[];
  const sorted = events.filter((e) => e.kind !== 'human').sort((a, b) => a.at - b.at);
  const frames: Frame[] = [];

  // the changes made in one moment, with what each moment did
  const moments: { list: EditEvent[]; before: LyricState; after: LyricState; added: number; gap: number }[] = [];
  let state = emptyState();
  for (let i = 0; i < sorted.length; ) {
    let n = i + 1;
    if (sorted[i].kind !== 'base') while (n < sorted.length && sorted[n].kind !== 'base' && sorted[n].at - sorted[n - 1].at <= SAME_MOMENT) n++;
    const list = sorted.slice(i, n);
    const after = list.reduce(applyEvent, state);
    moments.push({ list, before: state, after, added: lettersAdded(state, after), gap: i ? sorted[i].at - sorted[i - 1].at : 0 });
    state = after;
    i = n;
  }
  const pace = paceOf(moments);

  let clock = 0;
  let wall = sorted[0]?.at ?? 0;
  for (const m of moments) {
    const at = m.list[m.list.length - 1].at;
    const pasted = m.added >= PASTE_CHARS;
    if (pasted && spans.some((s) => at >= s.from && at <= s.to)) {
      const steps = humanSteps(m.before, m.after, { pace, cap });
      const total = steps.reduce((n, x) => n + x.wait, 0);
      const first = !frames.length;
      // with nothing before it, the writing leads up to the paste; otherwise it shares out the real pause
      const start = first ? at - total : wall;
      if (first) frames.push({ at: 0, wall: start, state: m.before, human: true });
      let into = 0;
      for (const x of steps) {
        into += x.wait;
        frames.push({ at: clock + into, wall: Math.round(start + ((at - start) * into) / total), state: x.state, caret: x.caret, human: true });
      }
      clock += total;
      wall = at;
      continue;
    }
    let s = m.before;
    for (const e of m.list) {
      if (frames.length) clock += Math.min(cap, Math.max(60, e.at - wall));
      s = applyEvent(s, e);
      wall = e.at;
      frames.push({ at: clock, wall, state: s });
    }
    if (pasted) frames[frames.length - 1].pasted = true;
  }
  return { frames, duration: clock, realSpan: frames.length ? frames[frames.length - 1].wall - frames[0].wall : 0, pace };
}

/** Index of the frame showing at replay time `t` (the last one whose time has come). */
export function frameIndexAt(tl: Timeline, t: number): number {
  let lo = 0;
  let hi = tl.frames.length - 1;
  if (hi < 0) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (tl.frames[mid].at <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * The state between two frames at `p` (0 to 1): what was cut goes letter by
 * letter from its end, then what was added is typed in its place.
 */
export function typewriter(from: LyricState, to: LyricState, p: number): LyricState {
  return typing(from, to, p).state;
}
function typing(from: LyricState, to: LyricState, p: number): { state: LyricState; caret: Caret | null } {
  if (p <= 0) return { state: from, caret: null };
  const old = new Map(from.sections.map((s) => [s.id, textOf(s)]));
  let caret: Caret | null = null;
  const sections = to.sections.map((s) => {
    const before = old.get(s.id) ?? '';
    const now = textOf(s);
    if (before === now) return s;
    const { pre, suf, gone, added } = middle(before, now);
    // cutting is quicker than writing
    const done = Math.min(1, p) * (gone * 0.3 + added);
    const cutting = done < gone * 0.3;
    const mid = cutting ? before.slice(pre, pre + gone - Math.floor(done / 0.3)) : now.slice(pre, pre + Math.round(done - gone * 0.3));
    const head = before.slice(0, pre) + mid;
    caret ??= caretAt(s.id, head);
    return p >= 1 ? s : { ...s, lines: (head + before.slice(before.length - suf)).split('\n') };
  });
  return { state: p >= 1 ? to : { ...to, sections }, caret };
}
const caretAt = (id: string, head: string): Caret => {
  const lines = head.split('\n');
  return { id, line: lines.length - 1, col: lines[lines.length - 1].length };
};

/** The state to draw at replay time `t`, with the change that is under way being typed, and where. */
export function viewAtTime(tl: Timeline, t: number): { state: LyricState; caret: Caret | null } {
  if (!tl.frames.length) return { state: emptyState(), caret: null };
  const i = frameIndexAt(tl, t);
  const next = tl.frames[i + 1];
  const cur = tl.frames[i];
  const rest = { state: cur.state, caret: cur.caret ?? (i ? typing(tl.frames[i - 1].state, cur.state, 1).caret : null) };
  if (!next || next.human) return rest;
  const into = t - (next.at - leadOf(tl, i + 1));
  return into > 0 ? typing(cur.state, next.state, into / leadOf(tl, i + 1)) : rest;
}
/** How long before a frame its typing starts: the time it takes to type, when there is that much. */
export function leadOf(tl: Timeline, i: number): number {
  const f = tl.frames[i];
  if (!i) return 0;
  const gap = f.at - tl.frames[i - 1].at;
  const natural = f.pasted ? 600 : Math.max(600, lettersAdded(tl.frames[i - 1].state, f.state) * tl.pace);
  return Math.min(gap, natural);
}
export const stateAtTime = (tl: Timeline, t: number): LyricState => viewAtTime(tl, t).state;

// ------------------------------------------------------------------ typing out what was pasted

/** The pastes a stretch of the replay touches, and whether any of it is typing that was made up. */
export function stretch(tl: Timeline, a: number, b: number): { pasted: Frame[]; human: Frame[] } {
  return {
    pasted: tl.frames.filter((f, i) => f.pasted && f.at >= a && f.at - leadOf(tl, i) <= b),
    human: tl.frames.filter((f) => f.human && f.at >= a && f.at <= b),
  };
}

/** Plain facts for the caption: how much was written, and over how long. */
export function describeReplay(tl: Timeline): string {
  if (!tl.frames.length) return '';
  const last = tl.frames[tl.frames.length - 1].state;
  const lines = last.sections.reduce((n, s) => n + s.lines.filter((l) => l.trim()).length, 0);
  const m = Math.round(tl.realSpan / 60000);
  const span = m < 1 ? 'under a minute' : m < 60 ? `${m} min` : m < 60 * 24 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.round(m / 60 / 24)} days`;
  return `${lines} line${lines === 1 ? '' : 's'}, written over ${span}`;
}

/** The displayed name of each section of a state (Verse, Chorus 2 …). */
export const namesOf = (s: LyricState) => sectionDisplayNames(s.sections);

// ------------------------------------------------------------------ compaction

/** Fold the oldest events into one starting point, so a long history stays small. */
export function compact(events: EditEvent[], keep: number): EditEvent[] {
  if (events.length <= keep + 1) return events;
  const marks = events.filter((e) => e.kind === 'human');
  if (marks.length) return [...compact(events.filter((e) => e.kind !== 'human'), keep), ...marks];
  const cut = events.length - keep;
  const base: EditEvent = { at: events[cut - 1].at, kind: 'base', state: stateAfter(events, cut) };
  return [base, ...events.slice(cut)];
}

// ------------------------------------------------------------------ recording changes

const structKey = (s: LyricState) => s.sections.map((x) => `${x.id}|${x.kind}|${x.label}`).join('\n');

/** What changed between two states of a song's lyrics, as events stamped `at`. */
export function changesBetween(prev: LyricState, next: LyricState, at: number): EditEvent[] {
  const out: EditEvent[] = [];
  if (structKey(prev) !== structKey(next)) out.push({ at, kind: 'struct', sections: next.sections.map((s) => ({ id: s.id, kind: s.kind, label: s.label })) });
  const before = new Map(prev.sections.map((s) => [s.id, textOf(s)]));
  for (const s of next.sections) {
    const now = textOf(s);
    // a brand new, still empty section is covered by the structure event
    if (before.has(s.id) ? before.get(s.id) !== now : now !== '') out.push({ at, kind: 'sec', id: s.id, text: now });
  }
  if (prev.title !== next.title) out.push({ at, kind: 'title', title: next.title });
  return out;
}
