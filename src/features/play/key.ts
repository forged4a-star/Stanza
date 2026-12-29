/** The key the Play page is in: one root and scale for the keys, pads and grid. */
import { noteName } from '../../core/music/theory';
import { T, type Spelled } from '../../core/studio/theory';
import type { PianoPrefs } from '../../core/studio/pianoPrefs';

export function playKey(p: PianoPrefs): { minor: boolean; root: Spelled; name: string; plain: string } {
  const degs = T.scale(p.scale).degs;
  const minor = p.scale !== 'chromatic' && degs.includes('b3');
  const names = minor ? T.MINOR_KEYS : T.MAJOR_KEYS;
  const root = T.parse(names.find((k) => T.pc(T.parse(k)) === p.root) ?? 'C');
  const plain = T.name(root).replace('♭', 'b').replace('♯', '#') + (minor ? 'm' : '');
  return { minor, root, name: `${T.name(root)} ${minor ? 'minor' : 'major'}`, plain };
}
export const rootName = (pc: number) => {
  const a = noteName(pc, false);
  const b = noteName(pc, true);
  return (a === b ? a : `${a} / ${b}`).replace(/#/g, '♯').replace(/b/g, '♭');
};
