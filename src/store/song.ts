/**
 * The open song. Every edit updates memory first (so typing never waits on
 * disk) and is pushed to the autosave queue in the same tick.
 */
import { placeFor } from '../core/page/drafts';
import { AppState } from 'react-native';
import { create } from 'zustand';
import {
  type ChordBar,
  type Line,
  type LineChord,
  type Note,
  type Recording,
  type SectionKind,
  type SectionWithLines,
  type SongDoc,
  sectionDisplayNames,
} from '../core/model';
import { joinClips, splitClip, tapeOf, type Clip, type Clips, type Span } from '../core/page/tape';
import { newId } from '../core/util/id';
import { keyName, keyPrefersFlats, parseKey, transposeChord } from '../core/music/theory';
import { applyOp, type LinePayload, type Op, type SectionPayload } from '../core/collab/ops';
import { getDb } from '../db/client';
import type { Db } from '../db/driver';
import * as repo from '../db/repo';
import { useWriting } from './writing';
import { SaveQueue, type SaveState } from '../db/saveQueue';

let queue: SaveQueue | null = null;

/** Co-writing hook: when a shared song is open, local edits are also sent as ops. */
let emitter: ((op: Op) => void) | null = null;
export function setCollabEmitter(fn: ((op: Op) => void) | null) {
  emitter = fn;
}
const emit = (op: Op) => emitter?.(op);
const linePayload = (l: Line): LinePayload => ({ id: l.id, text: l.text, locked: l.locked, alts: l.alts, chords: l.chords });
const sectionPayload = (s: SectionWithLines): SectionPayload => ({
  id: s.id,
  kind: s.kind,
  label: s.label,
  feeling: s.feeling,
  intensity: s.intensity,
  repeats: s.repeats,
  bars: s.bars,
  melody: s.melody,
  lines: s.lines.map(linePayload),
});
let dbRef: Db | null = null;

async function ensureQueue(): Promise<SaveQueue> {
  if (queue) return queue;
  dbRef = await getDb();
  queue = new SaveQueue(dbRef);
  queue.afterBatch = async (d, songIds) => {
    for (const id of songIds) {
      await repo.touchSong(d, id);
      await repo.refreshSearchText(d, id);
    }
  };
  queue.onState((s) => useSong.setState({ saveState: s }));
  return queue;
}

/** Flush pending writes (called when the app backgrounds and before navigation). */
export async function flushSaves(): Promise<void> {
  if (queue) await queue.flush();
}

AppState.addEventListener?.('change', (s) => {
  if (s !== 'active') {
    void flushSaves();
    const id = useSong.getState().doc?.song.id;
    if (id) void flushSaves().then(async () => repo.createSnapshot(await getDb(), id, '', true));
  }
});

export interface FocusRequest {
  lineId: string;
  /** caret position; -1 = end */
  caret: number;
  /** bumps so the same request can be re-issued */
  nonce: number;
}

interface SongStore {
  doc: SongDoc | null;
  recordings: Recording[];
  /** the tape laid beside each line, as stored (see core/page/tape) */
  clips: Clips;
  saveState: SaveState;
  focus: FocusRequest | null;
  /** id of the line being edited (for line-scoped tools) */
  activeLineId: string | null;
  loading: boolean;

  open: (id: string) => Promise<void>;
  close: () => Promise<void>;
  reload: () => Promise<void>;
  reloadRecordings: () => Promise<void>;

  /** put a stretch of a take beside a line; null takes the tape off it */
  setClip: (lineId: string, clip: Clip | null) => void;
  /**
   * Lay a new take down. Onto a line with words: all of it. Onto an empty line:
   * one phrase per line, from there on. With no line: a new part, "just sung".
   */
  layTake: (rec: Recording, parts: Span[], lineId: string | null) => void;
  /** a line ended here: the rest of its tape goes to the next line, or to a new one */
  splitTape: (lineId: string, at: number) => string | null;
  /** Cut a line: its words go to the scraps. Returns a way to undo it, or null if it is locked. */
  cutLine: (lineId: string) => (() => void) | null;

  /**
   * Take one line from an older draft. A line you rewrote gets its old words back and
   * keeps today's as another wording; a line you cut goes in again near its old neighbours.
   */
  bringBack: (draft: SectionWithLines[], lineId: string) => { sectionId: string; undo: () => void } | null;

  setTitle: (title: string) => void;
  setMeta: (patch: repo.SongPatch) => void;
  setTags: (tags: string[]) => void;

  setLineText: (lineId: string, text: string) => void;
  /**
   * Replace a whole section's lyric text (one line per row). Lines that didn't
   * change keep their identity; returns false (and changes nothing) if the
   * edit would alter a locked line.
   */
  setSectionText: (sectionId: string, text: string) => boolean;
  insertLineAfter: (lineId: string, text?: string, focus?: boolean) => string | null;
  appendLine: (sectionId: string, text?: string) => string;
  removeLine: (lineId: string, focusPrev?: boolean) => void;
  mergeWithPrevious: (lineId: string) => void;
  toggleLock: (lineId: string) => void;
  stashAlternate: (lineId: string) => void;
  cycleAlternate: (lineId: string, dir?: 1 | -1) => void;
  pickAlternate: (lineId: string, index: number) => void;
  deleteAlternate: (lineId: string, index: number) => void;
  setLineChords: (lineId: string, chords: LineChord[]) => void;

  addSection: (kind: SectionKind, atIndex?: number, lines?: string[]) => string;
  duplicateSection: (sectionId: string) => void;
  deleteSection: (sectionId: string) => void;
  moveSection: (from: number, to: number) => void;
  updateSection: (sectionId: string, patch: repo.SectionPatch) => void;
  setBars: (sectionId: string, bars: ChordBar[]) => void;
  setMelody: (sectionId: string, melody: Note[]) => void;

  /** apply an edit made by a co-writer (and save it) */
  applyRemoteOp: (op: Op) => void;
  /** move every chord (bars, lyric chords, key) by semitones */
  transposeSong: (semitones: number) => void;
  requestFocus: (lineId: string, caret?: number) => void;
  setActiveLine: (lineId: string | null) => void;
}

/** Find a line and its position. */
export function findLine(doc: SongDoc, lineId: string): { s: number; l: number; line: Line; section: SectionWithLines } | null {
  for (let s = 0; s < doc.sections.length; s++) {
    const l = doc.sections[s].lines.findIndex((x) => x.id === lineId);
    if (l >= 0) return { s, l, line: doc.sections[s].lines[l], section: doc.sections[s] };
  }
  return null;
}

let focusNonce = 0;

export const useSong = create<SongStore>((set, get) => {
  const songId = () => get().doc!.song.id;
  const push = (op: (d: import('../db/driver').SqlDriver) => Promise<void>, key: string | null = null) => {
    const id = get().doc?.song.id ?? null;
    useWriting.getState().edit();
    // straight into the queue, so a flush right after an edit always includes it
    if (queue) queue.push(op, key, id);
    else void ensureQueue().then((q) => q.push(op, key, id));
  };
  /** Immutable update of one section (and its lines). */
  const patchSection = (sectionId: string, fn: (s: SectionWithLines) => SectionWithLines) => {
    const doc = get().doc;
    if (!doc) return;
    set({ doc: { ...doc, sections: doc.sections.map((s) => (s.id === sectionId ? fn(s) : s)) } });
  };
  const patchLine = (lineId: string, fn: (l: Line) => Line) => {
    const doc = get().doc;
    if (!doc) return;
    const at = findLine(doc, lineId);
    if (!at) return;
    patchSection(at.section.id, (s) => ({ ...s, lines: s.lines.map((l) => (l.id === lineId ? fn(l) : l)) }));
  };
  const reindex = (lines: Line[]) => lines.map((l, i) => (l.sort === i ? l : { ...l, sort: i }));
  const tape = () => tapeOf(get().doc!, get().recordings, get().clips);
  const scrapLabel = (sectionId: string) => {
    const doc = get().doc!;
    const names = sectionDisplayNames(doc.sections);
    return names[doc.sections.findIndex((s) => s.id === sectionId)] ?? '';
  };

  return {
    doc: null,
    recordings: [],
    clips: {},
    saveState: 'saved',
    focus: null,
    activeLineId: null,
    loading: false,

    open: async (id) => {
      if (get().doc?.song.id === id) return;
      await get().close();
      set({ loading: true });
      await ensureQueue();
      const db = dbRef!;
      const doc = await repo.loadSong(db, id);
      if (!doc) {
        set({ loading: false });
        throw new Error('Song not found');
      }
      await repo.updateSong(db, id, { openedAt: Date.now() });
      await repo.setSetting(db, 'lastSong', id);
      const clips = await repo.loadTape(db, id);
      set({ doc, clips, loading: false, focus: null, activeLineId: null });
      void get().reloadRecordings();
      // a checkpoint of the song as it was when opened (skipped if unchanged)
      void repo.createSnapshot(db, id, '', true);
    },

    close: async () => {
      await flushSaves();
      set({ doc: null, recordings: [], clips: {}, focus: null, activeLineId: null });
    },

    reload: async () => {
      const doc = get().doc;
      if (!doc) return;
      await flushSaves();
      const fresh = await repo.loadSong(dbRef!, doc.song.id);
      const clips = await repo.loadTape(dbRef!, doc.song.id);
      if (fresh) set({ doc: fresh, clips });
      await get().reloadRecordings();
    },

    reloadRecordings: async () => {
      const doc = get().doc;
      if (!doc) return;
      await ensureQueue();
      set({ recordings: await repo.listRecordings(dbRef!, doc.song.id) });
    },

    setClip: (lineId, clip) => {
      const id = songId();
      const c = clip ?? { recordingId: '', from: 0, to: 0 };
      set({ clips: { ...get().clips, [lineId]: c } });
      push((d) => repo.saveClip(d, id, lineId, c), 'tape:' + lineId);
    },

    layTake: (rec, parts, lineId) => {
      const st = get();
      const doc = st.doc;
      if (!doc || !parts.length || rec.songId !== doc.song.id) return;
      if (!st.recordings.some((r) => r.id === rec.id)) set({ recordings: [rec, ...st.recordings] });
      const bit = (p: Span): Clip => ({ recordingId: rec.id, from: p.from, to: p.to });
      const all = bit({ from: parts[0].from, to: parts[parts.length - 1].to });
      const blank = doc.sections.length === 1 && doc.sections[0].lines.every((l) => !l.text.trim() && !tape()[l.id]);
      let at = (lineId && findLine(doc, lineId)) || (blank ? findLine(doc, doc.sections[0].lines[0].id) : null);
      if (at && (at.line.text.trim() || at.line.locked)) return get().setClip(at.line.id, all);
      let ids: string[];
      if (!at) {
        const part = st.addSection('custom', undefined, parts.map(() => ''));
        // it was sung, not typed: leave the keyboard alone
        set({ focus: st.focus });
        get().updateSection(part, { label: 'Just sung' });
        ids = get().doc!.sections.find((s) => s.id === part)!.lines.map((l) => l.id);
      } else {
        ids = [at.line.id];
        while (ids.length < parts.length) {
          at = findLine(get().doc!, ids[ids.length - 1])!;
          const next = at.section.lines[at.l + 1];
          const free = next && !next.text.trim() && !next.locked && !tape()[next.id];
          ids.push(free ? next.id : get().insertLineAfter(at.line.id, '', false)!);
        }
      }
      ids.forEach((x, i) => get().setClip(x, bit(parts[i])));
      // so the take is found under this part in Takes as well
      const home = findLine(get().doc!, ids[0])!;
      if (rec.sectionId !== home.section.id || rec.lineId !== ids[0]) {
        const patch = { sectionId: home.section.id, lineId: ids[0] };
        set({ recordings: get().recordings.map((r) => (r.id === rec.id ? { ...r, ...patch } : r)) });
        push((d) => repo.updateRecording(d, rec.id, patch));
      }
    },

    bringBack: (draft, lineId) => {
      const doc = get().doc;
      const old = draft.flatMap((s) => s.lines).find((l) => l.id === lineId);
      if (!doc || !old) return null;
      const here = findLine(doc, lineId);
      if (here && !here.line.locked) {
        const write = (text: string, alts: string[]) => {
          patchLine(lineId, (l) => ({ ...l, text, alts }));
          push((d) => repo.updateLine(d, lineId, { text, alts }), 'alts:' + lineId);
          emit({ t: 'lineText', lineId, text });
          emit({ t: 'lineMeta', lineId, patch: { alts } });
        };
        const { text, alts } = here.line;
        const rest = alts.filter((a) => a !== old.text);
        write(old.text, text.trim() && !rest.includes(text) ? [...rest, text] : rest);
        return {
          sectionId: here.section.id,
          undo: () => {
            // not if you have written over it since
            if (get().doc?.song.id === doc.song.id && findLine(get().doc!, lineId)?.line.text === old.text) write(text, alts);
          },
        };
      }
      const place = here ? { sectionId: here.section.id, index: here.l + 1 } : placeFor(draft, doc.sections, lineId);
      if (!place) return null;
      const line: Line = { ...old, id: newId(), sectionId: place.sectionId, sort: place.index, locked: false };
      const lines = [...doc.sections.find((s) => s.id === place.sectionId)!.lines];
      const afterLineId = lines[place.index - 1]?.id ?? null;
      lines.splice(place.index, 0, line);
      patchSection(place.sectionId, (s) => ({ ...s, lines: reindex(lines) }));
      push((d) => repo.insertLine(d, line));
      emit({ t: 'insertLine', sectionId: place.sectionId, afterLineId, line: linePayload(line) });
      return {
        sectionId: place.sectionId,
        undo: () => {
          if (get().doc?.song.id === doc.song.id) get().removeLine(line.id, false);
        },
      };
    },

    splitTape: (lineId, atMs) => {
      const doc = get().doc;
      const at = doc && findLine(doc, lineId);
      const two = at && tape()[lineId] ? splitClip(tape()[lineId], atMs) : null;
      if (!at || !two) return null;
      const next = at.section.lines[at.l + 1];
      const to = next && !tape()[next.id] ? next.id : get().insertLineAfter(lineId, '', false)!;
      get().setClip(lineId, two[0]);
      get().setClip(to, two[1]);
      return to;
    },

    cutLine: (lineId) => {
      const doc = get().doc;
      const at = doc && findLine(doc, lineId);
      if (!doc || !at || at.line.locked) return null;
      const { line, section, l: pos } = at;
      const clip = get().clips[lineId];
      const id = doc.song.id;
      const texts = [line.text, ...line.alts];
      if (section.lines.length === 1) {
        // a part keeps one line, so it is emptied instead
        const label = scrapLabel(section.id);
        const fill = (l: Pick<Line, 'text' | 'alts' | 'chords'>, scrap: boolean) => {
          patchLine(lineId, (x) => ({ ...x, ...l }));
          push(async (d) => {
            await repo.updateLine(d, lineId, l);
            if (scrap) for (const x of texts) await repo.addScrap(d, id, x, label);
            else await repo.unscrap(d, id, texts);
          });
          emit({ t: 'lineText', lineId, text: l.text });
          emit({ t: 'lineMeta', lineId, patch: { alts: l.alts, chords: l.chords } });
        };
        const had = !!tape()[lineId];
        fill({ text: '', alts: [], chords: [] }, true);
        if (had) get().setClip(lineId, null);
        return () => {
          if (get().doc?.song.id !== id || !findLine(get().doc!, lineId)) return;
          fill({ text: line.text, alts: line.alts, chords: line.chords }, false);
          const { [lineId]: _gone, ...rest } = get().clips;
          set({ clips: clip ? { ...rest, [lineId]: clip } : rest });
          push((d) => repo.saveClip(d, id, lineId, clip ?? null), 'tape:' + lineId);
        };
      }
      get().removeLine(lineId, false);
      return () => {
        const now = get().doc;
        const home = now?.song.id === id ? now.sections.find((s) => s.id === section.id) : null;
        if (!home || findLine(now!, lineId)) return;
        const i = Math.min(pos, home.lines.length);
        const back: Line = { ...line, sort: i };
        patchSection(home.id, (s) => ({ ...s, lines: reindex([...s.lines.slice(0, i), back, ...s.lines.slice(i)]) }));
        push(async (d) => {
          await repo.insertLine(d, back);
          await repo.unscrap(d, id, texts);
        });
        emit({ t: 'insertLine', sectionId: home.id, afterLineId: home.lines[i - 1]?.id ?? null, line: linePayload(back) });
      };
    },

    setTitle: (title) => {
      const doc = get().doc;
      if (!doc) return;
      set({ doc: { ...doc, song: { ...doc.song, title } } });
      const id = doc.song.id;
      push((d) => repo.updateSong(d, id, { title }), 'title:' + id);
      emit({ t: 'songMeta', patch: { title } });
    },

    setMeta: (patch) => {
      const doc = get().doc;
      if (!doc) return;
      set({ doc: { ...doc, song: { ...doc.song, ...patch } } });
      const id = doc.song.id;
      push((d) => repo.updateSong(d, id, patch));
      const shared: Record<string, unknown> = {};
      for (const k of ['title', 'key', 'bpm', 'timeSig', 'capo', 'feel'] as const) if (patch[k] !== undefined) shared[k] = patch[k];
      if (Object.keys(shared).length) emit({ t: 'songMeta', patch: shared });
    },

    setTags: (tags) => {
      const doc = get().doc;
      if (!doc) return;
      set({ doc: { ...doc, song: { ...doc.song, tags } } });
      const id = doc.song.id;
      push((d) => repo.setSongTags(d, id, tags), 'tags:' + id);
    },

    setLineText: (lineId, text) => {
      const doc = get().doc;
      if (!doc) return;
      const at = findLine(doc, lineId);
      if (!at || at.line.locked) return;
      if (!at.line.text.trim()) useWriting.getState().written(text.split('\n').filter((p) => p.trim()).length);
      if (!text.includes('\n')) {
        patchLine(lineId, (l) => ({ ...l, text }));
        push((d) => repo.updateLine(d, lineId, { text }), 'line:' + lineId);
        emit({ t: 'lineText', lineId, text });
        return;
      }
      // Enter or a multi-line paste: split into several lines
      const parts = text.replace(/\r\n?/g, '\n').split('\n');
      const first = parts.shift()!;
      patchLine(lineId, (l) => ({ ...l, text: first }));
      push((d) => repo.updateLine(d, lineId, { text: first }), 'line:' + lineId);
      emit({ t: 'lineText', lineId, text: first });
      let after = lineId;
      for (const p of parts) after = get().insertLineAfter(after, p, false)!;
      get().requestFocus(after, parts.length === 1 ? 0 : -1);
    },

    setSectionText: (sectionId, text) => {
      const doc = get().doc;
      const sec = doc?.sections.find((x) => x.id === sectionId);
      if (!doc || !sec) return false;
      const next = text.replace(/\r\n?/g, '\n').split('\n');
      const old = sec.lines;
      // unchanged lines at the top and bottom keep their ids untouched
      let pre = 0;
      while (pre < old.length && pre < next.length && old[pre].text === next[pre]) pre++;
      let suf = 0;
      while (suf < old.length - pre && suf < next.length - pre && old[old.length - 1 - suf].text === next[next.length - 1 - suf]) suf++;
      const oldMid = old.slice(pre, old.length - suf);
      const newMid = next.slice(pre, next.length - suf);
      if (!oldMid.length && !newMid.length) return true;
      if (oldMid.some((l) => l.locked)) return false;
      const lines: Line[] = [...old.slice(0, pre)];
      const writes: (() => void)[] = [];
      const deletes: (() => void)[] = [];
      const joined = newMid.join('\n');
      newMid.forEach((t, i) => {
        const o = oldMid[i];
        // a line that had no words now has some
        if (t.trim() && !(o && o.text.trim())) useWriting.getState().written();
        if (o) {
          lines.push({ ...o, text: t });
          writes.push(() => {
            push((d) => repo.updateLine(d, o.id, { text: t }), 'line:' + o.id);
            emit({ t: 'lineText', lineId: o.id, text: t });
          });
        } else {
          const line: Line = { id: newId(), sectionId, sort: 0, text: t, locked: false, alts: [], chords: [] };
          const after = lines[lines.length - 1]?.id ?? null;
          const at = lines.length;
          lines.push(line);
          writes.push(() => {
            push((d) => repo.insertLine(d, { ...line, sort: at }));
            emit({ t: 'insertLine', sectionId, afterLineId: after, line: linePayload(line) });
          });
        }
      });
      for (const o of oldMid.slice(newMid.length)) {
        // words that merely moved into a neighbouring line aren't "cut"
        const moved = !o.text.trim() || joined.includes(o.text.trim());
        deletes.push(() => {
          push((d) => repo.deleteLine(d, o.id, !moved));
          emit({ t: 'deleteLine', lineId: o.id });
        });
      }
      // a line that vanished without losing words gives its tape to the line above
      const strips = oldMid.length > newMid.length ? tape() : {};
      const heir = lines[lines.length - 1];
      let joined_: Clip | null = heir ? (strips[heir.id] ?? null) : null;
      for (const o of heir ? oldMid.slice(newMid.length) : []) {
        const more = !o.text.trim() || joined.includes(o.text.trim()) || heir.text.includes(o.text.trim());
        joined_ = (more && joinClips(joined_ ?? undefined, strips[o.id])) || joined_;
      }
      lines.push(...old.slice(old.length - suf));
      if (!lines.length) return false;
      patchSection(sectionId, (x) => ({ ...x, lines: reindex(lines) }));
      // deletes first so row positions line up for the inserts that follow
      deletes.forEach((w) => w());
      writes.forEach((w) => w());
      if (heir && joined_ && joined_.to !== strips[heir.id].to) get().setClip(heir.id, joined_);
      return true;
    },

    insertLineAfter: (lineId, text = '', focus = true) => {
      const doc = get().doc;
      if (!doc) return null;
      const at = findLine(doc, lineId);
      if (!at) return null;
      const line: Line = { id: newId(), sectionId: at.section.id, sort: at.l + 1, text, locked: false, alts: [], chords: [] };
      patchSection(at.section.id, (s) => {
        const lines = [...s.lines];
        lines.splice(at.l + 1, 0, line);
        return { ...s, lines: reindex(lines) };
      });
      push((d) => repo.insertLine(d, line));
      emit({ t: 'insertLine', sectionId: at.section.id, afterLineId: lineId, line: linePayload(line) });
      if (focus) get().requestFocus(line.id, 0);
      return line.id;
    },

    appendLine: (sectionId, text = '') => {
      const doc = get().doc!;
      const sec = doc.sections.find((s) => s.id === sectionId)!;
      const line: Line = { id: newId(), sectionId, sort: sec.lines.length, text, locked: false, alts: [], chords: [] };
      patchSection(sectionId, (s) => ({ ...s, lines: [...s.lines, line] }));
      push((d) => repo.insertLine(d, line));
      emit({ t: 'insertLine', sectionId, afterLineId: sec.lines[sec.lines.length - 1]?.id ?? null, line: linePayload(line) });
      get().requestFocus(line.id, -1);
      return line.id;
    },

    removeLine: (lineId, focusPrev = true) => {
      const doc = get().doc;
      if (!doc) return;
      const at = findLine(doc, lineId);
      if (!at || at.line.locked) return;
      // keep at least one line per section
      if (at.section.lines.length === 1) {
        if (at.line.text) get().setLineText(lineId, '');
        return;
      }
      patchSection(at.section.id, (s) => ({ ...s, lines: reindex(s.lines.filter((l) => l.id !== lineId)) }));
      push((d) => repo.deleteLine(d, lineId));
      emit({ t: 'deleteLine', lineId });
      if (focusPrev) {
        const prev = at.section.lines[at.l - 1] ?? at.section.lines[at.l + 1];
        if (prev) get().requestFocus(prev.id, -1);
      }
    },

    mergeWithPrevious: (lineId) => {
      const doc = get().doc;
      if (!doc) return;
      const at = findLine(doc, lineId);
      if (!at || at.l === 0) return;
      const prev = at.section.lines[at.l - 1];
      if (prev.locked || at.line.locked) return;
      const caret = prev.text.length;
      const joined = prev.text + (prev.text && at.line.text && !/\s$/.test(prev.text) ? ' ' : '') + at.line.text;
      patchLine(prev.id, (l) => ({ ...l, text: joined }));
      push((d) => repo.updateLine(d, prev.id, { text: joined }), 'line:' + prev.id);
      // the words moved up, so nothing goes to the scrapyard
      patchSection(at.section.id, (s) => ({ ...s, lines: reindex(s.lines.filter((l) => l.id !== lineId)) }));
      push((d) => repo.deleteLine(d, lineId, false));
      emit({ t: 'lineText', lineId: prev.id, text: joined });
      emit({ t: 'deleteLine', lineId });
      get().requestFocus(prev.id, caret);
    },

    toggleLock: (lineId) => {
      let locked = false;
      patchLine(lineId, (l) => ((locked = !l.locked), { ...l, locked }));
      push((d) => repo.updateLine(d, lineId, { locked }));
      emit({ t: 'lineMeta', lineId, patch: { locked } });
    },

    stashAlternate: (lineId) => {
      const at = findLine(get().doc!, lineId);
      if (!at || !at.line.text.trim() || at.line.locked) return;
      if (at.line.alts.includes(at.line.text)) return;
      const alts = [...at.line.alts, at.line.text];
      patchLine(lineId, (l) => ({ ...l, alts }));
      push((d) => repo.updateLine(d, lineId, { alts }), 'alts:' + lineId);
      emit({ t: 'lineMeta', lineId, patch: { alts } });
    },

    cycleAlternate: (lineId, dir = 1) => {
      const at = findLine(get().doc!, lineId);
      if (!at || !at.line.alts.length || at.line.locked) return;
      // the live text and the stash form a ring
      const ring = [at.line.text, ...at.line.alts];
      const next = dir === 1 ? [...ring.slice(1), ring[0]] : [ring[ring.length - 1], ...ring.slice(0, -1)];
      const [text, ...alts] = next;
      patchLine(lineId, (l) => ({ ...l, text, alts }));
      push((d) => repo.updateLine(d, lineId, { text, alts }), 'alts:' + lineId);
      emit({ t: 'lineText', lineId, text });
      emit({ t: 'lineMeta', lineId, patch: { alts } });
    },

    pickAlternate: (lineId, index) => {
      const at = findLine(get().doc!, lineId);
      if (!at || at.line.locked) return;
      const alts = [...at.line.alts];
      const [picked] = alts.splice(index, 1, at.line.text);
      if (picked === undefined) return;
      patchLine(lineId, (l) => ({ ...l, text: picked, alts }));
      push((d) => repo.updateLine(d, lineId, { text: picked, alts }), 'alts:' + lineId);
      emit({ t: 'lineText', lineId, text: picked });
      emit({ t: 'lineMeta', lineId, patch: { alts } });
    },

    deleteAlternate: (lineId, index) => {
      const at = findLine(get().doc!, lineId);
      if (!at) return;
      const alts = [...at.line.alts];
      const [gone] = alts.splice(index, 1);
      patchLine(lineId, (l) => ({ ...l, alts }));
      const id = songId();
      const label = scrapLabel(at.section.id);
      push(async (d) => {
        await repo.updateLine(d, lineId, { alts });
        if (gone) await repo.addScrap(d, id, gone, label);
      });
      emit({ t: 'lineMeta', lineId, patch: { alts } });
    },

    setLineChords: (lineId, chords) => {
      patchLine(lineId, (l) => ({ ...l, chords }));
      push((d) => repo.updateLine(d, lineId, { chords }), 'chords:' + lineId);
      emit({ t: 'lineMeta', lineId, patch: { chords } });
    },

    addSection: (kind, atIndex, lines = ['']) => {
      const doc = get().doc!;
      const index = atIndex ?? doc.sections.length;
      const id = newId();
      const sec: SectionWithLines = {
        id,
        songId: doc.song.id,
        kind,
        label: '',
        sort: index,
        collapsed: false,
        feeling: '',
        intensity: null,
        bars: [],
        melody: [],
        lines: lines.map((text, i) => ({ id: newId(), sectionId: id, sort: i, text, locked: false, alts: [], chords: [] })),
      };
      const sections = [...doc.sections];
      sections.splice(index, 0, sec);
      set({ doc: { ...doc, sections: sections.map((s, i) => ({ ...s, sort: i })) } });
      const sid = doc.song.id;
      push((d) => repo.insertSection(d, sid, index, { id, kind, lines: sec.lines.map((l) => ({ id: l.id, text: l.text })) }).then(() => undefined));
      emit({ t: 'insertSection', afterSectionId: index > 0 ? sections[index - 1].id : null, section: sectionPayload(sec) });
      get().requestFocus(sec.lines[sec.lines.length - 1].id, -1);
      return id;
    },

    duplicateSection: (sectionId) => {
      const doc = get().doc!;
      const i = doc.sections.findIndex((s) => s.id === sectionId);
      if (i < 0) return;
      const src = doc.sections[i];
      const id = newId();
      const copy: SectionWithLines = {
        ...src,
        id,
        sort: i + 1,
        collapsed: false,
        melody: src.melody.map((n) => ({ ...n, id: newId(), lineId: null, syl: null })),
        lines: src.lines.map((l) => ({ ...l, id: newId(), sectionId: id, locked: false })),
      };
      const sections = [...doc.sections];
      sections.splice(i + 1, 0, copy);
      set({ doc: { ...doc, sections: sections.map((s, k) => ({ ...s, sort: k })) } });
      const sid = doc.song.id;
      push((d) =>
        repo
          .insertSection(d, sid, i + 1, {
            id,
            kind: copy.kind,
            label: copy.label,
            feeling: copy.feeling,
            intensity: copy.intensity,
            repeats: copy.repeats,
            bars: copy.bars,
            melody: copy.melody,
            lines: copy.lines.map((l) => ({ id: l.id, text: l.text, alts: l.alts, chords: l.chords })),
          })
          .then(() => undefined)
      );
      emit({ t: 'insertSection', afterSectionId: src.id, section: sectionPayload(copy) });
    },

    deleteSection: (sectionId) => {
      const doc = get().doc!;
      if (doc.sections.length <= 1) {
        // never leave a song with no place to type: clear instead
        const only = doc.sections[0];
        const keep: Line = { id: newId(), sectionId: only.id, sort: 0, text: '', locked: false, alts: [], chords: [] };
        set({ doc: { ...doc, sections: [{ ...only, lines: [keep], bars: [], melody: [] }] } });
        push(async (d) => {
          for (const l of only.lines) await repo.deleteLine(d, l.id);
          await repo.insertLine(d, keep);
          await repo.updateSection(d, only.id, { bars: [], melody: [] });
        });
        return;
      }
      set({ doc: { ...doc, sections: doc.sections.filter((s) => s.id !== sectionId).map((s, i) => ({ ...s, sort: i })) } });
      push((d) => repo.deleteSection(d, sectionId));
      emit({ t: 'deleteSection', sectionId });
    },

    moveSection: (from, to) => {
      const doc = get().doc!;
      if (from === to || to < 0 || to >= doc.sections.length) return;
      const sections = [...doc.sections];
      const [m] = sections.splice(from, 1);
      sections.splice(to, 0, m);
      set({ doc: { ...doc, sections: sections.map((s, i) => ({ ...s, sort: i })) } });
      const ids = sections.map((s) => s.id);
      const sid = doc.song.id;
      push((d) => repo.reorderSections(d, sid, ids), 'order:' + sid);
      emit({ t: 'moveSection', sectionId: m.id, toIndex: to });
    },

    updateSection: (sectionId, patch) => {
      patchSection(sectionId, (s) => ({ ...s, ...patch }));
      push((d) => repo.updateSection(d, sectionId, patch), 'sec:' + sectionId + ':' + Object.keys(patch).sort().join(','));
      const { collapsed: _c, ...shared } = patch;
      if (Object.keys(shared).length) emit({ t: 'sectionMeta', sectionId, patch: shared });
    },

    setBars: (sectionId, bars) => get().updateSection(sectionId, { bars }),
    setMelody: (sectionId, melody) => get().updateSection(sectionId, { melody }),

    applyRemoteOp: (op) => {
      const doc = get().doc;
      if (!doc) return;
      const next = applyOp(doc, op);
      if (next === doc) return;
      set({ doc: next });
      const songId = doc.song.id;
      const sectionOf = (lineId: string) => next.sections.find((s) => s.lines.some((l) => l.id === lineId));
      switch (op.t) {
        case 'lineText':
          push((d) => repo.updateLine(d, op.lineId, { text: op.text }), 'line:' + op.lineId);
          break;
        case 'lineMeta':
          push((d) => repo.updateLine(d, op.lineId, op.patch));
          break;
        case 'insertLine': {
          const sec = sectionOf(op.line.id);
          const line = sec?.lines.find((l) => l.id === op.line.id);
          if (line) push((d) => repo.insertLine(d, line));
          break;
        }
        case 'deleteLine':
          push((d) => repo.deleteLine(d, op.lineId));
          break;
        case 'insertSection': {
          const i = next.sections.findIndex((s) => s.id === op.section.id);
          const s = next.sections[i];
          push((d) =>
            repo
              .insertSection(d, songId, i, { id: s.id, kind: s.kind, label: s.label, feeling: s.feeling, intensity: s.intensity, repeats: s.repeats, bars: s.bars, melody: s.melody, lines: s.lines.map((l) => ({ id: l.id, text: l.text, locked: l.locked, alts: l.alts, chords: l.chords })) })
              .then(() => undefined)
          );
          break;
        }
        case 'deleteSection':
          push((d) => repo.deleteSection(d, op.sectionId));
          break;
        case 'moveSection': {
          const ids = next.sections.map((s) => s.id);
          push((d) => repo.reorderSections(d, songId, ids), 'order:' + songId);
          break;
        }
        case 'sectionMeta':
          push((d) => repo.updateSection(d, op.sectionId, op.patch));
          break;
        case 'songMeta':
          push((d) => repo.updateSong(d, songId, op.patch));
          break;
      }
    },

    transposeSong: (semi) => {
      const doc = get().doc;
      if (!doc || !semi) return;
      const key = parseKey(doc.song.key);
      const newKey = key ? { tonic: (key.tonic + semi + 120) % 12, mode: key.mode } : null;
      const flats = newKey ? keyPrefersFlats(newKey) : undefined;
      const tr = (c: string) => (flats === undefined ? transposeChord(c, semi) : transposeChord(c, semi, flats));
      for (const s of doc.sections) {
        if (s.bars.length) get().setBars(s.id, s.bars.map((b) => ({ chords: b.chords.map(tr) })));
        if (s.melody.length) get().setMelody(s.id, s.melody.map((n) => ({ ...n, pitch: n.pitch + semi })));
        for (const l of s.lines) if (l.chords.length) get().setLineChords(l.id, l.chords.map((c) => ({ ...c, chord: tr(c.chord) })));
      }
      if (newKey) get().setMeta({ key: keyName(newKey) });
    },

    requestFocus: (lineId, caret = -1) => set({ focus: { lineId, caret, nonce: ++focusNonce } }),
    setActiveLine: (lineId) => set({ activeLineId: lineId }),
  };
});

/** Database handle for screens that need direct queries. */
export async function db(): Promise<Db> {
  await ensureQueue();
  return dbRef!;
}
