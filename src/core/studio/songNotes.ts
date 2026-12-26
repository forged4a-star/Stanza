/** What you write about a song, apart from its lyrics: its feeling, loose notes, and the autopsy. */

export const AUTOPSY_LAYERS: { id: string; name: string; ask: string }[] = [
  { id: 'literal', name: 'Literal meaning', ask: 'What happens, in plain words?' },
  { id: 'feeling', name: 'Feeling', ask: 'What should someone feel? Do they?' },
  { id: 'psychology', name: 'Psychology', ask: 'What keeps a listener here, and where might they leave?' },
  { id: 'character', name: 'Character', ask: 'Who’s talking, and what are they not saying?' },
  { id: 'story', name: 'Story', ask: 'What changes from the first line to the last?' },
  { id: 'symbols', name: 'Symbols', ask: 'Which objects or images come back, and what do they stand for?' },
  { id: 'words', name: 'Word choice', ask: 'Which words are only yours? Which are filler?' },
  { id: 'phonetics', name: 'Sound of the words', ask: 'How do the vowels on the big notes feel to sing?' },
  { id: 'rhythm', name: 'Rhythm', ask: 'Do the stresses land on the beat? Where are the gaps?' },
  { id: 'melody', name: 'Melody', ask: 'What’s the shape, and what’s the one leap people remember?' },
  { id: 'harmony', name: 'Harmony', ask: 'What do the chords say that the words don’t?' },
  { id: 'arrangement', name: 'Arrangement', ask: 'What enters and leaves, and when?' },
  { id: 'production', name: 'Production', ask: 'How close, how wide, how rough does it sound?' },
  { id: 'context', name: 'Context', ask: 'Where does it sit among your other songs and your influences?' },
  { id: 'readings', name: 'Other readings', ask: 'What else could a stranger think it’s about?' },
];

export interface SongNotes {
  /** the core feeling, in one sentence */
  feeling: string;
  notes: string;
  layers: Record<string, string>;
  best: string;
  worst: string;
  /** most important first */
  changes: [string, string, string];
  /** the top change is made and recorded */
  changed: boolean;
}

export function cleanSongNotes(raw: unknown): SongNotes {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const layers = (r.layers && typeof r.layers === 'object' ? r.layers : {}) as Record<string, unknown>;
  const c = Array.isArray(r.changes) ? r.changes : [];
  return {
    feeling: str(r.feeling),
    notes: str(r.notes),
    layers: Object.fromEntries(AUTOPSY_LAYERS.filter((l) => str(layers[l.id])).map((l) => [l.id, str(layers[l.id])])),
    best: str(r.best),
    worst: str(r.worst),
    changes: [str(c[0]), str(c[1]), str(c[2])],
    changed: r.changed === true,
  };
}

/** `takes`: how many recordings the song has */
export function autopsyProgress(n: SongNotes, takes: number): { filled: number; total: number; done: boolean } {
  const boxes = [...AUTOPSY_LAYERS.map((l) => n.layers[l.id] ?? ''), n.best, n.worst, ...n.changes];
  const filled = boxes.filter((x) => x.trim()).length;
  return { filled, total: boxes.length, done: filled === boxes.length && n.changed && takes > 0 };
}
