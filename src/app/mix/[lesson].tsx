/** The start of a Mix: the idea again, something to write from, and a blank song. */
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { MIXES, mixOf, type MixLesson } from '../../core/mix/lessons';
import { openMixes } from '../../core/mix/session';
import { SONGCRAFT } from '../../core/studio/songcraft';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { LearnPage } from '../../features/learn/parts';
import { Big, Lyric, Name, Say, Way } from '../../features/mix/bits';
import { useMix } from '../../store/mix';
import { currentWorldId } from '../../store/world';
import { Button } from '../../ui/kit';
import { space } from '../../ui/theme';

export default function MixRoute() {
  const { lesson } = useLocalSearchParams<{ lesson: string }>();
  const m = mixOf(lesson);
  if (!m)
    return (
      <LearnPage title="Mix" testID="mix-page" home="/learn?track=songwriting">
        <Say>There’s no Mix for that lesson yet.</Say>
      </LearnPage>
    );
  return <Start key={m.lesson} m={m} />;
}

function Start({ m }: { m: MixLesson }) {
  const [at, setAt] = useState(() => Math.floor(Math.random() * m.prompts.length));
  const [others, setOthers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<{ id: string; title: string }[]>([]);
  useFocusEffect(
    useCallback(() => {
      let on = true;
      void (async () => {
        const db = await getDb();
        const found: { id: string; title: string }[] = [];
        for (const id of openMixes(useMix.getState(), m.lesson)) {
          const doc = await repo.loadSong(db, id);
          const first = doc?.sections.flatMap((s) => s.lines).find((l) => l.text.trim())?.text.trim();
          if (doc) found.push({ id, title: doc.song.title.trim() || first || 'Untitled' });
          if (found.length === 3) break;
        }
        if (on) setOpen(found);
      })();
      return () => {
        on = false;
      };
    }, [m.lesson])
  );
  const start = async (prompt: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const { song } = await repo.createSong(await getDb(), { world: currentWorldId() });
      useMix.getState().put(song.id, { lesson: m.lesson, prompt });
      router.push(`/song/${song.id}` as never);
    } finally {
      setBusy(false);
    }
  };
  return (
    <LearnPage title="Mix" testID="mix-page" home="/learn?track=songwriting">
      <Big>{SONGCRAFT.find((l) => l.id === m.lesson)!.t}</Big>
      <Say bright>{m.recap}</Say>
      <Say>{`Hear it in “${m.example.song}” by ${m.example.who}. ${m.example.what}`}</Say>
      <Way onPress={() => router.push(`/learn/lesson/${m.lesson}` as never)} testID="mix-lesson">Read the whole lesson</Way>
      <View style={{ marginTop: space.xl, gap: space.sm }}>
        <Name>write about</Name>
        <Lyric testID="mix-idea">{m.prompts[at]}</Lyric>
        <Way onPress={() => setAt((at + 1) % m.prompts.length)} testID="mix-another">Something else</Way>
      </View>
      <Say>Type it or sing it. Don’t fix anything yet. The coach stays quiet until you’re done.</Say>
      <Button kind="primary" title="Start writing" busy={busy} onPress={() => void start(m.prompts[at])} style={{ minHeight: 56 }} testID="mix-start" />
      <Way onPress={() => void start('')} testID="mix-own">Start with my own idea</Way>
      {!others && <Way onPress={() => setOthers(true)} testID="mix-others">Practice another idea</Way>}
      {others && (
        <View style={{ marginTop: space.md }}>
          <Name>write a song with</Name>
          {MIXES.filter((x) => x !== m).map((x) => (
            <Way key={x.lesson} onPress={() => router.replace(`/mix/${x.lesson}` as never)} testID={`mix-to-${x.lesson}`}>{SONGCRAFT.find((l) => l.id === x.lesson)!.t}</Way>
          ))}
        </View>
      )}
      {open.length > 0 && (
        <View style={{ marginTop: space.lg }}>
          <Name>not finished yet</Name>
          {open.map((x) => (
            <Way key={x.id} onPress={() => router.push(`/song/${x.id}` as never)} testID="mix-resume">{x.title}</Way>
          ))}
        </View>
      )}
    </LearnPage>
  );
}
