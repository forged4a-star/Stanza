/** A part can be played more than once. Everything that plays or measures a song goes through `unroll`. */
import { sectionDisplayNames, type Section, type SectionWithLines, type SongDoc } from '../model';

export const MAX_REPEATS = 4;
export const repeatsOf = (s: { repeats?: number }): number => Math.min(MAX_REPEATS, Math.max(1, Math.round(s.repeats ?? 1) || 1));

/** Length of a section played once, in sixteenth steps: chord bars or melody, whichever is longer, whole bars. */
export function sectionSteps(s: Pick<SectionWithLines, 'bars' | 'melody'>, timeSig: [number, number]): number {
  const barSteps = (timeSig[0] * 16) / timeSig[1];
  const fromBars = s.bars.length * barSteps;
  const fromMelody = s.melody.reduce((m, n) => Math.max(m, n.start + n.length), 0);
  return Math.ceil(Math.max(fromBars, fromMelody) / barSteps) * barSteps;
}

/** The song as it is heard: repeated parts written out in full (the words are left as they are). */
export function unroll(doc: SongDoc): SongDoc {
  if (!doc.sections.some((s) => repeatsOf(s) > 1)) return doc;
  const barSteps = (doc.song.timeSig[0] * 16) / doc.song.timeSig[1];
  return {
    ...doc,
    sections: doc.sections.map((s) => {
      const n = repeatsOf(s);
      if (n === 1) return s;
      const steps = sectionSteps(s, doc.song.timeSig);
      const once = s.bars.length ? Array.from({ length: steps / barSteps }, (_, i) => s.bars[i] ?? { chords: [] }) : [];
      const times = Array.from({ length: n }, (_, k) => k);
      return { ...s, repeats: 1, bars: times.flatMap(() => once), melody: times.flatMap((k) => s.melody.map((m) => ({ ...m, start: m.start + k * steps }))) };
    }),
  };
}

const REPEAT = /(?:^|[\s\])])\(?\s?[x×]\s?(\d+)\)?\s*$/i;
/** "[Chorus] (x2)" → 2 */
export const repeatsIn = (heading: string): number => repeatsOf({ repeats: Number(REPEAT.exec(heading)?.[1] ?? 1) });

/** Section names for a printed sheet: "Chorus ×2". */
export const headings = (sections: Pick<Section, 'kind' | 'label' | 'repeats'>[], mark = ' ×'): string[] =>
  sectionDisplayNames(sections).map((n, i) => (repeatsOf(sections[i]) > 1 ? `${n}${mark}${repeatsOf(sections[i])}` : n));

/** "[Chorus] (x2)", the form that can be pasted back in */
export const textHeadings = (sections: Pick<Section, 'kind' | 'label' | 'repeats'>[]): string[] =>
  sectionDisplayNames(sections).map((n, i) => `[${n}]${repeatsOf(sections[i]) > 1 ? ` (x${repeatsOf(sections[i])})` : ''}`);
