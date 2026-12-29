/** Putting chords and melodies you find while playing into the open song. */
import { newId } from '../../core/util/id';
import { sectionDisplayNames } from '../../core/model';
import type { MelodyNote } from '../../core/studio/loop';
import { findLine, useSong } from '../../store/song';
import { confirm, toast } from '../../ui/Dialogs';

/** The section new chords go to: the one being edited, else the first. */
export function targetSection() {
  const st = useSong.getState();
  const d = st.doc!;
  const at = st.activeLineId ? findLine(d, st.activeLineId) : null;
  return at ? at.section : d.sections[0];
}
export function targetName(): string {
  const d = useSong.getState().doc;
  if (!d?.sections.length) return 'the song';
  return sectionDisplayNames(d.sections)[d.sections.indexOf(targetSection())];
}

export function appendBars(chords: string[]) {
  const sec = targetSection();
  if (!sec) return;
  useSong.getState().setBars(sec.id, [...sec.bars, ...chords.map((c) => ({ chords: [c] }))]);
  toast(`Added to ${targetName()}`);
}

/** Make this the section's melody. Asks first when there is one already. */
export async function melodyToSection(notes: MelodyNote[]) {
  const sec = targetSection();
  if (!sec || !notes.length) return;
  if (sec.melody.length && !(await confirm(`Replace the melody of ${targetName()}?`, 'The one it has now will be gone. You can undo it from Versions.', 'Replace'))) return;
  useSong.getState().setMelody(sec.id, notes.map((n) => ({ ...n, id: newId() })));
  toast(`Now the melody of ${targetName()}`);
}
