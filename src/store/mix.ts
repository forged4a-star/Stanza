/** Mixes in progress and words typed in drills, saved in the settings table. */
import { create } from 'zustand';
import { cleanMix, type MixData, type MixSession } from '../core/mix/session';
import { getDb } from '../db/client';
import * as repo from '../db/repo';

const KEY = 'mix';
let saving: Promise<unknown> = Promise.resolve();

interface MixStore extends MixData {
  load: () => Promise<void>;
  put: (songId: string, patch: Partial<MixSession>) => void;
  write: (drill: string, boxes: string[]) => void;
}

export const useMix = create<MixStore>((set, get) => {
  const save = (next: Partial<MixData>) => {
    set(next);
    const { sessions, boxes } = get();
    saving = saving.then(async () => repo.setSetting(await getDb(), KEY, { sessions, boxes })).catch(() => {});
  };
  return {
    sessions: {},
    boxes: {},
    load: async () => {
      await saving;
      set(cleanMix(await repo.getSetting<unknown>(await getDb(), KEY, null)));
    },
    put: (songId, patch) => {
      const old = get().sessions[songId] ?? { lesson: '', prompt: '', heart: null, raw: null, seen: [], t: 0 };
      save({ sessions: { ...get().sessions, [songId]: { ...old, ...patch, t: Date.now() } } });
    },
    write: (drill, boxes) => save({ boxes: { ...get().boxes, [drill]: boxes } }),
  };
});
