/** The open studio session: the project, what is selected, undo, and saving as you go. */
import { create } from 'zustand';
import { encodeWav } from '../../audio/wav';
import { writeAudio } from '../../audio/storage';
import * as K from '../../core/daw/project';
import { parseBand, defaultBand } from '../../core/band/settings';
import type { Recording, SongDoc } from '../../core/model';
import { newId } from '../../core/util/id';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { flushSaves, useSong } from '../../store/song';
import { toast } from '../../ui/Dialogs';
import * as E from './engine';

export type Side = 'track' | 'lyrics' | 'takes';
interface DawState {
  songId: string | null;
  p: K.Project | null;
  /** selected clips */
  picked: string[];
  trackId: string | null;
  /** the clip open in the editor below */
  editing: string | null;
  side: Side;
  /** pixels for one step */
  zoom: number;
  playing: boolean;
  recording: 'mic' | 'notes' | null;
  /** selected notes in the editor */
  notes: string[];
  /** letters on the keyboard play the selected track */
  keys: boolean;
  undo: K.Project[];
  redo: K.Project[];
  /** goes up when a recording has been decoded, so waveforms draw */
  loaded: number;
}
export const useDaw = create<DawState>(() => ({ songId: null, p: null, picked: [], trackId: null, editing: null, side: 'lyrics', zoom: 6, playing: false, recording: null, notes: [], keys: false, undo: [], redo: [], loaded: 0 }));
const get = useDaw.getState;
const set = useDaw.setState;

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saving: Promise<unknown> = Promise.resolve();
let dirty = false;
/** Write the session now. Resolves once it is stored. */
export function saveNow(): Promise<unknown> {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  const { songId, p } = get();
  if (dirty && songId && p) {
    dirty = false;
    saving = saving.then(async () => repo.saveStudio(await getDb(), songId, p)).catch(() => toast('The session could not be saved. Is the disk full?'));
  }
  return saving;
}
function put(p: K.Project) {
  dirty = true;
  E.setProject(p);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void saveNow(), 500);
}

let lastKey = '';
let lastAt = 0;
/** Change the project. Edits with the same `key` close together undo as one (a slider); a key starting with ! is one drag, however slow. */
export function edit(fn: (p: K.Project) => K.Project, key = '') {
  const { p, undo } = get();
  if (!p) return;
  const next = fn(p);
  if (next === p) return;
  const same = !!key && key === lastKey && (key[0] === '!' || Date.now() - lastAt < 900);
  lastKey = key;
  lastAt = Date.now();
  set({ p: next, undo: same ? undo : [...undo.slice(-99), p], redo: [] });
  put(next);
}
export const endGesture = () => void (lastKey = '');
function travel(back: boolean) {
  const { p, undo, redo } = get();
  const from = back ? undo : redo;
  const to = from[from.length - 1];
  if (!p || !to || get().recording) return;
  lastKey = '';
  const bpm = to.bpm !== p.bpm ? to.bpm : null;
  set(back ? { p: to, undo: undo.slice(0, -1), redo: [...redo, p] } : { p: to, redo: redo.slice(0, -1), undo: [...undo, p] });
  if (bpm) useSong.getState().setMeta({ bpm });
  put(to);
  const live = new Set(to.tracks.flatMap((t) => t.clips.map((c) => c.id)));
  set((s) => ({ picked: s.picked.filter((x) => live.has(x)), editing: s.editing && live.has(s.editing) ? s.editing : null }));
}
export const undo = () => travel(true);
export const redo = () => travel(false);

function fetchFiles(p: K.Project) {
  for (const f of new Set(p.tracks.flatMap((t) => t.clips.flatMap((c) => (c.kind === 'audio' ? [c.file] : []))))) if (E.fileNow(f) === undefined) void E.loadFile(f).then(() => set((s) => ({ loaded: s.loaded + 1 })));
}

/** Open a song's session, or start one. */
export async function openSession(songId: string): Promise<boolean> {
  await closeSession();
  await useSong.getState().open(songId);
  const doc = useSong.getState().doc;
  if (doc?.song.id !== songId) return false;
  const saved = K.cleanProject(await repo.getStudio(await getDb(), songId));
  let p = saved ?? { ...K.emptyProject(doc.song.bpm || 90, doc.song.timeSig), markers: K.markersOf(doc) };
  // the tempo may have been changed on the writing side; the parts follow the song until something is placed on them
  if (doc.song.bpm && doc.song.bpm !== p.bpm) p = { ...p, bpm: doc.song.bpm };
  if (!p.tracks.some((t) => t.clips.length)) p = { ...p, sig: doc.song.timeSig, markers: K.markersOf(doc) };
  set({ songId, p, picked: [], trackId: p.tracks[0]?.id ?? null, editing: null, notes: [], undo: [], redo: [], playing: false, recording: null });
  E.seek(0);
  E.setProject(p);
  E.warm(p);
  fetchFiles(p);
  return true;
}
export async function closeSession() {
  if (get().recording) await stopRecording();
  E.stop();
  await saveNow();
  await flushSaves();
  set({ songId: null, p: null });
}

E.whenStopped(() => set({ playing: false }));
export async function togglePlay() {
  if (get().recording) return stopRecording();
  if (E.isPlaying()) return E.stop();
  set({ playing: true });
  await E.play();
}
export function toStart() {
  const { p } = get();
  E.seek(p?.loop.on && E.position() > p.loop.a + 0.5 ? p.loop.a : 0);
}

const track = () => get().p?.tracks.find((t) => t.id === get().trackId) ?? null;
export function addNewTrack(kind: K.TrackKind, over: Partial<K.Track> = {}): K.Track {
  const p = get().p!;
  const same = p.tracks.filter((t) => t.kind === kind).length;
  const made = K.newTrack(kind, p.tracks.length, over);
  const t = over.name ? made : { ...made, name: same ? `${made.name} ${same + 1}` : made.name };
  edit((q) => K.addTrack(q, t));
  set({ trackId: t.id });
  return t;
}
/** An audio track for something new: the selected one, if it is free from there on. */
function audioTrackAt(at: number, len: number): string {
  const p = get().p!;
  const free = (t: K.Track) => t.kind === 'audio' && !t.clips.some((c) => c.at < at + len && K.clipEnd(c, p) > at);
  const now = track();
  if (now && free(now)) return now.id;
  return (p.tracks.find((t) => free(t) && !t.clips.length) ?? addNewTrack('audio')).id;
}

// ------------------------------------------------------------------ recording

let recAt = 0;
let taken: K.DawNote[] = [];
const down = new Map<string, K.DawNote>();
export const recordedFrom = () => recAt;

export async function toggleRecord() {
  if (get().recording) return stopRecording();
  const p = get().p;
  if (!p) return;
  if (E.isPlaying()) E.stop();
  let t = track();
  if (!t) t = addNewTrack('audio');
  const kind = t.kind === 'audio' ? 'mic' : 'notes';
  recAt = K.snapTo(E.position(), K.beatSteps(p));
  taken = [];
  down.clear();
  if (kind === 'notes') set({ keys: true });
  try {
    set({ recording: kind, playing: true });
    await E.record(recAt, kind === 'mic');
  } catch (e) {
    set({ recording: null, playing: false });
    toast((e as Error)?.name === 'NotFoundError' ? 'No microphone found. Plug one in and try again.' : 'Stanza can’t use the microphone. Check that it is allowed in your computer’s privacy settings.');
  }
}
export async function stopRecording() {
  const { recording: kind, songId, trackId } = get();
  const p = get().p!;
  if (!kind) return;
  const started = E.rolling();
  const end = E.position();
  for (const k of [...down.keys()]) lift(k);
  const heard = E.finishRecording();
  set({ recording: null, playing: false });
  E.seek(recAt);
  if (!started || !trackId) return;
  if (kind === 'notes') {
    if (!taken.length) return;
    const bar = K.barSteps(p);
    const len = Math.max(bar, Math.ceil((Math.max(end, recAt + Math.max(...taken.map((n) => n.s + n.l))) - recAt) / bar - 0.05) * bar);
    const c: K.NoteClip = { id: newId(), kind: 'notes', name: 'Played', at: recAt, len, from: 0, notes: taken };
    edit((q) => K.addClip(q, trackId, c));
    set({ picked: [c.id], editing: c.id });
    return;
  }
  if (!heard || heard.samples.length < heard.sampleRate * 0.15) return;
  const n = 1 + p.tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'audio').length;
  await placeSound(encodeWav(heard.samples, heard.sampleRate), 'wav', 'audio/wav', `Studio take ${n}`, recAt, trackId, songId);
}

/** Keep a sound as one of the song's takes and put it on the timeline. */
async function placeSound(bytes: Uint8Array, ext: string, mime: string, name: string, at: number, trackId: string | null, songId: string | null) {
  const buf = await E.decode(bytes);
  const file = await writeAudio(bytes, ext);
  await repo.addRecording(await getDb(), { songId, title: name, file, mime, durationMs: buf.duration * 1000 });
  void useSong.getState().reloadRecordings();
  await E.loadFile(file);
  if (get().songId === songId) placeFile(file, name, buf.duration, at, trackId);
}
function placeFile(file: string, name: string, dur: number, at: number, trackId: string | null) {
  const p = get().p!;
  const c: K.AudioClip = { id: newId(), kind: 'audio', name, file, at, from: 0, dur, full: dur, gain: 1, fadeIn: 0, fadeOut: 0 };
  const to = trackId ?? audioTrackAt(at, dur / K.stepSec(p));
  edit((q) => K.addClip(q, to, c));
  set((s) => ({ picked: [c.id], trackId: to, loaded: s.loaded + 1 }));
  // a recording can't be made again: store it now
  void saveNow();
}
export async function addTake(r: Recording, at = E.position()) {
  const buf = await E.loadFile(r.file);
  if (!buf) return void toast('That take’s sound is not on this computer.');
  placeFile(r.file, r.title || `Take ${r.takeNo}`, buf.duration, K.snapTo(at, get().p!.snap), null);
}
export async function importFiles(list: File[], at: number, trackId: string | null = null) {
  const songId = get().songId;
  let to = trackId;
  for (const f of list) {
    try {
      const ext = (f.name.split('.').pop() || 'wav').toLowerCase().replace(/[^a-z0-9]/g, '');
      await placeSound(new Uint8Array(await f.arrayBuffer()), ext, f.type || 'audio/wav', f.name.replace(/\.[^.]+$/, ''), at, to, songId);
      to = null;
    } catch {
      toast(`“${f.name}” is not a sound this computer can read.`);
    }
  }
}

// ------------------------------------------------------------------ playing by hand

export function press(id: string, p: number, v = 0.7) {
  const t = track();
  if (!t || t.kind === 'audio') return;
  E.noteOn(id, t, p, v);
  if (get().recording === 'notes' && E.rolling() && !down.has(id)) down.set(id, { id: newId(), p, s: Math.max(0, E.position() - recAt), l: 1, v });
}
export function lift(id: string) {
  E.noteOff(id);
  const n = down.get(id);
  if (!n) return;
  down.delete(id);
  taken = [...taken, { ...n, l: Math.max(0.25, E.position() - recAt - n.s) }];
}

// ------------------------------------------------------------------ clips

export function pick(ids: string[], trackId?: string) {
  set((s) => ({ picked: ids, notes: [], ...(trackId && { trackId }), editing: s.editing && ids.length === 1 ? ids[0] : s.editing }));
}
export function splitHere() {
  const { p, picked } = get();
  if (!p) return;
  const at = K.snapTo(E.position(), Math.min(p.snap, 1));
  const ids = picked.length ? picked : (track()?.clips.map((c) => c.id) ?? []);
  edit((q) => {
    const next = K.splitClips(q, ids, at);
    return next.tracks.some((t, i) => t.clips.length !== q.tracks[i].clips.length) ? next : (toast('Put the playhead inside the clip you want to cut.'), q);
  });
}
export function repeatPicked() {
  const { p, picked } = get();
  if (!p || !picked.length) return;
  const r = K.repeatClips(p, picked);
  edit(() => r.p);
  set({ picked: r.ids });
}
let copied: string[] = [];
export const copyPicked = () => void (copied = get().picked);
/** Copies of what was copied, starting at the playhead. */
export function pasteHere() {
  const { p } = get();
  const from = p ? copied.flatMap((id) => K.findClip(p, id)?.clip.at ?? []) : [];
  if (!p || !from.length) return;
  const r = K.repeatClips(p, copied);
  const now = Math.min(...r.ids.map((id) => K.findClip(r.p, id)!.clip.at));
  edit(() => K.moveClips(r.p, r.ids, K.snapTo(E.position(), p.snap) - now));
  set({ picked: r.ids });
}
export function removePicked() {
  const { picked, editing, notes } = get();
  if (editing && notes.length) {
    edit((p) => K.setNotes(p, editing, (all) => all.filter((n) => !notes.includes(n.id))));
    return set({ notes: [] });
  }
  if (!picked.length) return;
  edit((p) => K.removeClips(p, picked));
  set({ picked: [], editing: editing && picked.includes(editing) ? null : editing });
}
/** An empty clip a bar long where you double-clicked, ready to be filled. */
export function newNotes(trackId: string, at: number) {
  const p = get().p!;
  const bar = K.barSteps(p);
  const c: K.NoteClip = { id: newId(), kind: 'notes', name: '', at: Math.floor(at / bar) * bar, len: bar, from: 0, notes: [] };
  edit((q) => K.addClip(q, trackId, c));
  set({ picked: [c.id], editing: c.id, trackId });
}
export function setTempo(bpm: number) {
  const x = Math.round(Math.max(30, Math.min(300, bpm)));
  if (!Number.isFinite(x) || x === get().p?.bpm) return;
  edit((p) => ({ ...p, bpm: x }), 'bpm');
  useSong.getState().setMeta({ bpm: x });
}

/** Drums, bass, chords and melody from the song's own chords. */
export async function bringBand() {
  const { doc } = useSong.getState();
  const p = get().p;
  if (!doc || !p) return;
  const raw = await repo.getBand(await getDb(), doc.song.id);
  const same = { ...doc, song: { ...doc.song, bpm: p.bpm, timeSig: p.sig } } as SongDoc;
  const tracks = K.bandTracks(same, raw ? parseBand(raw) : defaultBand(doc), p.tracks.length);
  edit((q) => ({ ...q, tracks: [...q.tracks, ...tracks], markers: K.markersOf(same) }));
  set({ trackId: tracks[0]?.id ?? get().trackId });
  E.warm(get().p!);
  if (!doc.sections.some((s) => s.bars.length)) toast('This song has no chords yet, so you got drums. Add chords on the writing page for bass and chords.');
}

/** Finish what is going on and store everything. The desktop window waits for this before it closes. */
export async function settle() {
  if (get().recording) await stopRecording();
  await saveNow();
  await flushSaves();
}
