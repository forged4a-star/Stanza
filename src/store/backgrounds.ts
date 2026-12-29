/** Every world's background, kept in memory so any screen can draw with it. */
import { create } from 'zustand';
import { defaultBackground, LEARN_SCOPE, parseBackground, type Background } from '../core/worlds/background';
import { deleteAudio } from '../audio/storage';
import { getDb } from '../db/client';
import * as repo from '../db/repo';
import { setWorldBackground, worldBackgrounds } from '../db/worlds';

const LEARN_KEY = 'learnBackground';

interface Store {
  by: Record<string, Background>;
  load: () => Promise<void>;
  /** paint a world (or Learn); `save: false` shows it without saving, for sliders */
  set: (scope: string, bg: Background, save?: boolean) => void;
}

export const useBackgrounds = create<Store>((set, get) => ({
  by: {},
  load: async () => {
    const db = await getDb();
    const by: Record<string, Background> = {};
    for (const w of await worldBackgrounds(db)) by[w.id] = parseBackground(w.background, w.id);
    by[LEARN_SCOPE] = parseBackground(await repo.getSetting<unknown>(db, LEARN_KEY, ''), LEARN_SCOPE);
    set({ by });
  },
  set: (scope, bg, save = true) => {
    set({ by: { ...get().by, [scope]: bg } });
    if (!save) return;
    void (async () => {
      const db = await getDb();
      if (scope === LEARN_SCOPE) await repo.setSetting(db, LEARN_KEY, bg);
      else await setWorldBackground(db, scope, JSON.stringify(bg));
    })();
  },
}));

// one object per world: a new one on every read would make every screen redraw forever
const defaults: Record<string, Background> = {};
export const backgroundOf = (by: Record<string, Background>, scope: string) => by[scope] ?? (defaults[scope] ??= defaultBackground(scope));

/** Forget a photo nothing uses any more. */
export async function dropPhoto(name: string) {
  if (!Object.values(useBackgrounds.getState().by).some((b) => b.kind === 'photo' && b.photo === name)) await deleteAudio(name).catch(() => {});
}
