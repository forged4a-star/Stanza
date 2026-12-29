/** The song a Mix page is about, opened if it isn't yet, and what the coach makes of it. */
import { useCallback, useEffect, useMemo } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { coachNotes, heartNow, nextNote, type Heart, type Note } from '../../core/mix/coach';
import { MIXES } from '../../core/mix/lessons';
import { isOpen, type MixSession } from '../../core/mix/session';
import type { SongDoc } from '../../core/model';
import { useMix } from '../../store/mix';
import { useSong } from '../../store/song';
import { useStudio } from '../../store/studio';

export interface Coached {
  heart: Heart | null;
  notes: Note[];
  note: Note | null;
}
export function useCoach(doc: SongDoc | null, mix: MixSession | undefined): Coached {
  return useMemo(() => {
    const heart = doc && mix ? heartNow(doc.sections, mix.heart) : null;
    const notes = doc && heart ? coachNotes(doc.sections, heart, mix?.lesson ?? '') : [];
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

/** What the coach points at comes back in Practice. */
export function usePointed(drill: string | undefined) {
  useEffect(() => {
    const st = useStudio.getState();
    if (drill && !st.s.prac[drill]?.hard) st.edit((s) => void (s.prac[drill] = { n: s.prac[drill]?.n ?? 0, t: Date.now(), hard: 1 }));
  }, [drill]);
}

/** The whole song to the coach. One already under way goes on where it was. */
export function takeToCoach(songId: string) {
  if (!isOpen(useMix.getState().sessions[songId])) useMix.getState().put(songId, { lesson: MIXES[0].lesson, prompt: '', heart: null, raw: null, seen: [], taken: 1, hid: undefined, done: undefined });
  router.push(`/mix/song/${songId}` as never);
}

export const toSong = (id: string) => router.dismissTo(`/song/${id}` as never);
