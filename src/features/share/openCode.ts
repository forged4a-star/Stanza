/** Paste any code: look at what is in it, ask, then add it all where it belongs. */
import { decodeShare, describeShared, type Shared } from '../../core/share/code';
import { mergeStudio } from '../../core/studio/progress';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { addSharedSongs } from '../../db/shared';
import { useSettings } from '../../store/settings';
import { useStudio } from '../../store/studio';
import { currentWorldId } from '../../store/world';
import { confirm, toast } from '../../ui/Dialogs';
import { openSong } from '../nav/openSong';

export async function openCode(text: string): Promise<Shared | null> {
  const x = decodeShare(text);
  if (!x || 'error' in x) {
    toast(x ? x.error : 'There is no code in that text. Copy the whole message and paste it again.');
    return null;
  }
  const what = describeShared(x);
  if (what === 'nothing') {
    toast('This code is empty.');
    return null;
  }
  const names = [...x.songs.map((s) => s.title || 'Untitled'), ...x.macros.map((m) => m.name), ...x.strums.map((s) => s.name), ...x.cards.map((c) => c.name)];
  const list = names.slice(0, 8).join(', ') + (names.length > 8 ? ` and ${names.length - 8} more` : '');
  if (!(await confirm(`Add ${what}?`, `${list}${list ? '\n\n' : ''}Nothing you have is replaced.`, 'Add'))) return null;
  const db = await getDb();
  const made = await addSharedSongs(db, x.songs, currentWorldId());
  if (x.macros.length || x.progress) {
    if (!useStudio.getState().loaded) await useStudio.getState().load();
    useStudio.getState().edit((s) => {
      if (x.progress) Object.assign(s, mergeStudio(s, x.progress));
      const have = new Set(Object.values(s.macros).map((m) => `${m.name}|${m.n}`));
      let o = Math.max(-1, ...Object.values(s.macros).map((m) => m.o));
      x.macros.forEach((m, i) => {
        if (!have.has(`${m.name}|${m.n}`)) s.macros[`m${Date.now()}x${i}`] = { ...m, o: ++o, t: Date.now() };
      });
    });
  }
  if (x.strums.length) useSettings.getState().set({ customStrums: [...useSettings.getState().customStrums, ...x.strums] });
  for (const c of x.cards) await repo.saveCardStyle(db, c.name, c.spec);
  toast(`Added ${what}`, made.length === 1 ? { label: 'Open', run: () => openSong(made[0]) } : undefined);
  return x;
}
