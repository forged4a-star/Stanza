/** The song a Mix page is about, opened if it isn't yet, and what the coach makes of it. */
import { useCallback, useMemo } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { heartNow, nextNote, notesFor, type Heart, type Note } from '../../core/mix/coach';
import type { MixSession } from '../../core/mix/session';
import type { SongDoc } from '../../core/model';
import { useMix } from '../../store/mix';
import { useSong } from '../../store/song';

export interface Coached {
  heart: Heart | null;
  notes: Note[];
  note: Note | null;
}
export function useCoach(doc: SongDoc | null, mix: MixSession | undefined): Coached {
  return useMemo(() => {
    const heart = doc && mix ? heartNow(doc.sections, mix.heart) : null;
    const notes = doc && heart ? notesFor(doc.sections, heart) : [];
    return { heart, notes, note: nextNote(notes, mix?.seen ?? []) };
  }, [doc, mix]);
}

export function useMixSong(id: string): { doc: SongDoc | null; mix: MixSession | undefined } & Coached {
  const open = useSong((s) => s.doc);
  const mix = useMix((s) => s.sessions[id]);
  useFocusEffect(
    useCallback(() => {
      useSong
        .getState()
        .open(id)
        .catch(() => router.replace('/learn?track=songwriting'));
    }, [id])
  );
  const doc = open?.song.id === id ? open : null;
  return { doc, mix, ...useCoach(doc, mix) };
}

export const toSong = (id: string) => router.dismissTo(`/song/${id}` as never);
