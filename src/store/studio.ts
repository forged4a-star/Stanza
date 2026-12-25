/** Learning progress and macros, saved in the settings table. */
import { create } from 'zustand';
import { cleanStudio, dayKey, freshStudio, type Studio } from '../core/studio/progress';
import { getDb } from '../db/client';
import * as repo from '../db/repo';

export const STUDIO_KEY = 'studio';

interface StudioStore {
  s: Studio;
  loaded: boolean;
  load: () => Promise<void>;
  /** change a copy of the record, show it and save it */
  edit: (f: (s: Studio) => void) => void;
}

let saving: Promise<unknown> = Promise.resolve();

export const useStudio = create<StudioStore>((set, get) => ({
  s: freshStudio(),
  loaded: false,
  load: async () => {
    await saving;
    set({ s: cleanStudio(await repo.getSetting<unknown>(await getDb(), STUDIO_KEY, null)), loaded: true });
  },
  edit: (f) => {
    const s = JSON.parse(JSON.stringify(get().s)) as Studio;
    f(s);
    set({ s });
    saving = saving.then(async () => repo.setSetting(await getDb(), STUDIO_KEY, s)).catch(() => {});
  },
}));

export const flushStudio = () => saving;

/** one more question answered today (keeps the streak) */
export const countToday = (s: Studio) => {
  const k = dayKey();
  s.days[k] = (s.days[k] ?? 0) + 1;
};
