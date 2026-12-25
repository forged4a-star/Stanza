/** Songs to and from a share code. */
import type { SharedSong } from '../core/share/code';
import { SECTION_KINDS, type SongDoc } from '../core/model';
import { repeatsOf } from '../core/song/repeats';
import { newId } from '../core/util/id';
import type { Db } from './driver';
import * as repo from './repo';

/** What a code says about a song: everything but takes, notes to yourself and your own organising. */
export function sharedSong(doc: SongDoc): SharedSong {
  const { title, key, bpm, capo, timeSig, feel } = doc.song;
  return {
    title,
    key,
    bpm: Math.round(bpm),
    capo,
    timeSig,
    // a strum you made is only on this phone
    feel: feel && !feel.startsWith('custom:') ? feel : '',
    sections: doc.sections.map((s) => ({
      kind: SECTION_KINDS.includes(s.kind) ? s.kind : 'custom',
      label: s.label,
      repeats: repeatsOf(s),
      bars: s.bars.map((b) => b.chords),
      lines: s.lines.map((l) => ({ text: l.text, chords: l.chords })),
      melody: s.melody.map(({ pitch, start, length }) => ({ pitch, start, length })),
    })),
  };
}

export async function addSharedSongs(db: Db, songs: SharedSong[], world: string): Promise<string[]> {
  const out: string[] = [];
  const at = Date.now();
  for (const s of songs) {
    const sections = s.sections.length ? s.sections : [{ kind: 'verse' as const, label: '', repeats: 1, bars: [], lines: [], melody: [] }];
    const doc: SongDoc = {
      song: { id: newId(), title: s.title, folderId: null, status: 'draft', pinned: false, tags: [], key: s.key, bpm: s.bpm, timeSig: s.timeSig, capo: s.capo, feel: s.feel, createdAt: at, updatedAt: at, openedAt: at, deletedAt: null },
      sections: sections.map((p, i) => {
        const id = newId();
        const lines = p.lines.length ? p.lines : [{ text: '', chords: [] }];
        return {
          id,
          songId: '',
          kind: p.kind,
          label: p.label,
          sort: i,
          collapsed: false,
          feeling: '',
          intensity: null,
          repeats: p.repeats,
          bars: p.bars.map((chords) => ({ chords })),
          melody: p.melody.map((n) => ({ ...n, id: newId() })),
          lines: lines.map((l, k) => ({ id: newId(), sectionId: id, sort: k, text: l.text, locked: false, alts: [], chords: l.chords })),
        };
      }),
    };
    out.push((await repo.importSongDoc(db, doc, { world })).song.id);
  }
  return out;
}
