/** Imported words in place of a song's own. What belongs to a part (its chords, melody, notes and takes) stays with that part. */
import type { SongDoc } from '../model';
import type { ImportedSection } from './importText';

export function replaceSections(doc: SongDoc, next: ImportedSection[], newId: () => string): SongDoc['sections'] {
  const left = [...doc.sections];
  return next.map((s, i) => {
    // the first verse takes over from the first verse, the second chorus from the second
    const at = left.findIndex((x) => x.kind === s.kind);
    const old = at < 0 ? undefined : left.splice(at, 1)[0];
    const id = old?.id ?? newId();
    const spare = [...(old?.lines ?? [])];
    const texts = s.lines.length ? s.lines : [{ text: '', chords: [] }];
    // a line that is the same is the same line, wherever it moved to
    const same = texts.map((l) => {
      const k = l.text.trim() ? spare.findIndex((x) => x.text === l.text) : -1;
      return k < 0 ? undefined : spare.splice(k, 1)[0];
    });
    return {
      id,
      songId: doc.song.id,
      kind: s.kind,
      label: s.label || old?.label || '',
      sort: i,
      collapsed: old?.collapsed ?? false,
      feeling: old?.feeling ?? '',
      intensity: old?.intensity ?? null,
      repeats: s.repeats ?? old?.repeats,
      bars: s.bars.length ? s.bars.map((c) => ({ chords: [c] })) : (old?.bars ?? []),
      melody: old?.melody ?? [],
      lines: texts.map((l, k) => {
        const was = same[k];
        return { id: was?.id ?? newId(), sectionId: id, sort: k, text: l.text, locked: was?.locked ?? false, alts: was?.alts ?? [], chords: l.chords.length ? l.chords : (was?.chords ?? []) };
      }),
    };
  });
}
