/**
 * The lyric card being designed: its style (spec), what it shows (content),
 * and undo/redo over both. Every change is saved with the song a moment
 * later, so reopening the studio brings the card back as it was.
 */
import { create } from 'zustand';
import { presetById } from '../core/cards/presets';
import { DEFAULT_SPEC, decodeStyle, parseSpec, type CardContent, type CardLine, type CardSpec } from '../core/cards/spec';
import { sectionDisplayNames, type SongDoc } from '../core/model';
import { getDb } from '../db/client';
import * as repo from '../db/repo';
import { getSettings } from './settings';
import { flushSaves } from './song';

type Module = Exclude<keyof CardSpec, 'version' | 'presetId'>;
interface Snap {
  spec: CardSpec;
  content: CardContent;
}

export interface StudioSection {
  id: string;
  name: string;
  lineIds: string[];
}

interface CardStudioStore {
  songId: string | null;
  spec: CardSpec;
  content: CardContent;
  history: Snap[];
  future: Snap[];
  /** the song's parts, for picking lines */
  sections: StudioSection[];
  styles: repo.CardStyle[];
  status: 'idle' | 'loading' | 'ready';
  load(songId: string, opts?: { sectionId?: string }): Promise<void>;
  applyPreset(id: string): void;
  /** replace the whole style (shuffle, remix, a saved style), keeping the words */
  applySpec(spec: CardSpec): void;
  set<K extends Module>(module: K, patch: Partial<CardSpec[K]>, opts?: { live?: boolean }): void;
  toggleHighlight(lineId: string, word: number): void;
  toggleLine(lineId: string): void;
  useSection(sectionId: string): void;
  /** credits text that comes from settings: not part of undo */
  setCreditText(patch: Partial<Pick<CardContent, 'artist' | 'handle'>>): void;
  undo(): void;
  redo(): void;
  save(): Promise<void>;
  saveStyle(name: string): Promise<void>;
  deleteStyle(id: string): Promise<void>;
  importStyle(code: string): string | null;
  close(): void;
}

const HISTORY = 80;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
/** slider drags and similar repeated changes fold into one undo step */
let lastKey = '';
let lastAt = 0;

const emptyContent = (): CardContent => ({ lineIds: [], lines: [], highlights: [], title: '', artist: '', handle: '', sectionLabel: '' });

export function linesOf(doc: SongDoc): { lines: CardLine[]; sections: StudioSection[] } {
  const names = sectionDisplayNames(doc.sections);
  const lines: CardLine[] = [];
  const sections: StudioSection[] = [];
  doc.sections.forEach((s, i) => {
    const ids: string[] = [];
    for (const l of s.lines) {
      if (!l.text.trim()) continue;
      lines.push({ id: l.id, text: l.text, chords: l.chords.map((c) => ({ syl: c.syl, chord: c.chord })) });
      ids.push(l.id);
    }
    if (ids.length) sections.push({ id: s.id, name: names[i], lineIds: ids });
  });
  return { lines, sections };
}

/** the name of the part the first chosen line is in */
function labelFor(sections: StudioSection[], lineIds: string[]): string {
  return sections.find((s) => s.lineIds.includes(lineIds[0]))?.name ?? '';
}

export const useCardStudio = create<CardStudioStore>((set, get) => {
  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      void get().save();
    }, 500);
  };

  /** make a change that can be undone */
  const commit = (next: Partial<Snap>, key = '') => {
    const s = get();
    const now = Date.now();
    const fold = !!key && key === lastKey && now - lastAt < 1200;
    lastKey = key;
    lastAt = now;
    set({
      spec: next.spec ?? s.spec,
      content: next.content ?? s.content,
      history: fold ? s.history : [...s.history, { spec: s.spec, content: s.content }].slice(-HISTORY),
      future: [],
    });
    scheduleSave();
  };

  return {
    songId: null,
    spec: DEFAULT_SPEC,
    content: emptyContent(),
    history: [],
    future: [],
    sections: [],
    styles: [],
    status: 'idle',

    async load(songId, opts = {}) {
      set({ status: 'loading', songId });
      await flushSaves();
      const db = await getDb();
      const [doc, saved, styles, settings] = await Promise.all([repo.loadSong(db, songId), repo.getSongCard(db, songId), repo.listCardStyles(db), getSettings()]);
      if (!doc) {
        set({ status: 'idle', songId: null });
        throw new Error('That song is gone');
      }
      const { lines, sections } = linesOf(doc);
      const known = new Set(lines.map((l) => l.id));
      let lineIds = (saved?.content.lineIds ?? []).filter((id) => known.has(id));
      const asked = opts.sectionId ? sections.find((s) => s.id === opts.sectionId) : null;
      if (asked) lineIds = asked.lineIds;
      if (!lineIds.length) lineIds = sections[0]?.lineIds ?? [];
      const highlights = (saved?.content.highlights ?? []).filter((h) => known.has(h.split(':')[0]));
      const content: CardContent = {
        lineIds,
        lines,
        highlights,
        title: doc.song.title.trim() || 'Untitled',
        artist: settings.artistName,
        handle: settings.handle,
        sectionLabel: labelFor(sections, lineIds),
      };
      lastKey = '';
      set({ spec: saved?.spec ?? DEFAULT_SPEC, content, sections, styles, history: [], future: [], status: 'ready' });
    },

    applyPreset(id) {
      const p = presetById(id);
      if (!p) return;
      // a photo the writer picked stays when the new look uses one
      const photo = get().spec.background.photo;
      const spec = parseSpec(JSON.parse(JSON.stringify(p.spec)));
      if (spec.background.kind === 'photo' || photo) spec.background.photo = photo;
      commit({ spec });
    },

    applySpec(spec) {
      const photo = get().spec.background.photo;
      const next = parseSpec(JSON.parse(JSON.stringify(spec)));
      if (!next.background.photo) next.background.photo = photo;
      commit({ spec: next });
    },

    set(module, patch, opts = {}) {
      const s = get();
      const spec = parseSpec({ ...s.spec, [module]: { ...s.spec[module], ...patch } });
      commit({ spec }, opts.live ? `${module}:${Object.keys(patch).join(',')}` : '');
    },

    toggleHighlight(lineId, word) {
      const c = get().content;
      const key = `${lineId}:${word}`;
      const highlights = c.highlights.includes(key) ? c.highlights.filter((h) => h !== key) : [...c.highlights, key];
      commit({ content: { ...c, highlights } });
    },

    toggleLine(lineId) {
      const s = get();
      const c = s.content;
      const on = c.lineIds.includes(lineId);
      if (on && c.lineIds.length === 1) return;
      // keep the song's order
      const want = new Set(on ? c.lineIds.filter((id) => id !== lineId) : [...c.lineIds, lineId]);
      const lineIds = c.lines.map((l) => l.id).filter((id) => want.has(id));
      commit({ content: { ...c, lineIds, sectionLabel: labelFor(s.sections, lineIds) } });
    },

    useSection(sectionId) {
      const s = get();
      const sec = s.sections.find((x) => x.id === sectionId);
      if (!sec) return;
      commit({ content: { ...s.content, lineIds: sec.lineIds, sectionLabel: sec.name } });
    },

    setCreditText(patch) {
      set({ content: { ...get().content, ...patch } });
    },

    undo() {
      const s = get();
      const prev = s.history[s.history.length - 1];
      if (!prev) return;
      lastKey = '';
      set({ spec: prev.spec, content: { ...prev.content, artist: s.content.artist, handle: s.content.handle }, history: s.history.slice(0, -1), future: [{ spec: s.spec, content: s.content }, ...s.future] });
      scheduleSave();
    },

    redo() {
      const s = get();
      const next = s.future[0];
      if (!next) return;
      lastKey = '';
      set({ spec: next.spec, content: { ...next.content, artist: s.content.artist, handle: s.content.handle }, history: [...s.history, { spec: s.spec, content: s.content }], future: s.future.slice(1) });
      scheduleSave();
    },

    async save() {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      const s = get();
      if (!s.songId || s.status !== 'ready') return;
      await repo.saveSongCard(await getDb(), s.songId, s.spec, s.content);
    },

    async saveStyle(name) {
      const db = await getDb();
      await repo.saveCardStyle(db, name, get().spec);
      set({ styles: await repo.listCardStyles(db) });
    },

    async deleteStyle(id) {
      const db = await getDb();
      await repo.deleteCardStyle(db, id);
      set({ styles: await repo.listCardStyles(db) });
    },

    importStyle(code) {
      const r = decodeStyle(code);
      if (!r.ok) return r.error;
      get().applySpec(r.spec);
      return null;
    },

    close() {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = null;
      set({ songId: null, status: 'idle', history: [], future: [], content: emptyContent(), sections: [] });
    },
  };
});
