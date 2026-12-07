/**
 * The lyric video being edited: the saved project, the song's lines it shows,
 * and the render plan built from them. Every change rebuilds the plan and is
 * saved a moment later. Timing runs here (decode the sound, analyse, draft).
 */
import { create } from 'zustand';
import { decodeStored } from '../audio/decode';
import { detectTempo } from '../core/dsp/analyze';
import { alignLyrics } from '../core/video/align';
import { applyDraft } from '../core/video/draft';
import { reconcile, videoLines, type VideoLine } from '../core/video/lyrics';
import { buildPlan, type PlanError, type RenderPlan } from '../core/video/plan';
import { newProject, type VideoProject } from '../core/video/types';
import type { SongDoc } from '../core/model';
import { getDb } from '../db/client';
import * as repo from '../db/repo';
import { flushSaves } from './song';

interface VideoStore {
  project: VideoProject | null;
  doc: SongDoc | null;
  lines: VideoLine[];
  plan: RenderPlan | null;
  planError: PlanError['error'] | null;
  status: 'idle' | 'loading' | 'timing' | 'ready';
  open(id: string): Promise<void>;
  create(songId: string, opts?: { recordingId?: string }): Promise<string>;
  update(patch: Partial<VideoProject>): void;
  timeLyrics(opts?: { onlyLineIds?: string[] }): Promise<void>;
  /** save now (leaving the editor) */
  flush(): Promise<void>;
  close(): void;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function rebuild(p: VideoProject, lines: VideoLine[]) {
  const r = buildPlan(p, lines);
  return 'error' in r ? { plan: null, planError: r.error } : { plan: r, planError: null };
}

async function loadDoc(songId: string): Promise<SongDoc | null> {
  await flushSaves();
  return repo.loadSong(await getDb(), songId);
}

export const useVideo = create<VideoStore>((set, get) => ({
  project: null,
  doc: null,
  lines: [],
  plan: null,
  planError: null,
  status: 'idle',

  async open(id) {
    set({ status: 'loading' });
    const db = await getDb();
    const p = await repo.getVideo(db, id);
    if (!p) {
      set({ project: null, status: 'idle' });
      throw new Error('Video not found');
    }
    const doc = await loadDoc(p.songId);
    const lines = doc ? videoLines(doc, p.sectionIds) : [];
    // lyrics edited since the last visit: keep what still matches, flag the rest
    const project = p.sectionIds.length && p.lines.length ? reconcile(p, lines) : p;
    set({ project, doc, lines, status: 'ready', ...rebuild(project, lines) });
    if (project !== p) void repo.saveVideo(db, project);
  },

  async create(songId, opts = {}) {
    const db = await getDb();
    const doc = await loadDoc(songId);
    const n = (await repo.listVideos(db, songId)).length;
    const p = newProject(songId, `Video ${n + 1}`);
    if (doc) {
      const recs = await repo.listRecordings(db, songId);
      const rec = opts.recordingId ? recs.find((r) => r.id === opts.recordingId) : null;
      const firstWithWords = doc.sections.find((s) => s.lines.some((l) => l.text.trim()));
      const sec = (rec?.sectionId && doc.sections.find((s) => s.id === rec.sectionId)) || firstWithWords || doc.sections[0];
      if (sec) p.sectionIds = [sec.id];
      if (rec) p.sound = { kind: 'take', recordingId: rec.id, file: rec.file, start: 0, end: rec.durationMs / 1000 };
      p.bpm = doc.song.bpm;
    }
    await repo.saveVideo(db, p);
    return p.id;
  },

  update(patch) {
    const p = get().project;
    if (!p) return;
    const sectionsChanged = patch.sectionIds && patch.sectionIds.join() !== p.sectionIds.join();
    const doc = get().doc;
    const lines = sectionsChanged && doc ? videoLines(doc, patch.sectionIds!) : get().lines;
    let next: VideoProject = { ...p, ...patch, updatedAt: Date.now() };
    if (sectionsChanged) next = reconcile(next, lines);
    set({ project: next, lines, ...rebuild(next, lines) });
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void getDb().then((db) => repo.saveVideo(db, get().project!)), 600);
  },

  async timeLyrics(opts = {}) {
    const p = get().project;
    if (!p?.sound) return;
    set({ status: 'timing' });
    try {
      const doc = (await loadDoc(p.songId)) ?? get().doc;
      const all = doc ? videoLines(doc, p.sectionIds) : get().lines;
      const pcm = await decodeStored(p.sound.file);
      const a = Math.max(0, Math.floor(p.sound.start * pcm.sampleRate));
      const b = Math.min(pcm.samples.length, Math.floor(p.sound.end * pcm.sampleRate));
      const samples = pcm.samples.subarray(a, Math.max(a, b));
      const target = opts.onlyLineIds ? all.filter((l) => opts.onlyLineIds!.includes(l.lineId)) : all;
      const result = alignLyrics(target, samples, pcm.sampleRate);
      // every line has a state before the draft fills it in
      let next = reconcile({ ...p }, all);
      next = applyDraft(next, result, { keepEdits: true });
      const tempo = detectTempo(samples, pcm.sampleRate);
      next.bpm = tempo && tempo.confidence >= 0.3 ? Math.round(tempo.bpm) : (doc?.song.bpm ?? next.bpm);
      next.updatedAt = Date.now();
      set({ project: next, doc, lines: all, status: 'ready', ...rebuild(next, all) });
      await repo.saveVideo(await getDb(), next);
    } catch (e) {
      set({ status: 'ready' });
      throw e;
    }
  },

  async flush() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    const p = get().project;
    if (p) await repo.saveVideo(await getDb(), p);
  },

  close() {
    set({ project: null, doc: null, lines: [], plan: null, planError: null, status: 'idle' });
  },
}));
