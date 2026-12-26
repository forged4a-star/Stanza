/** The coach: first which line matters, then one spot at a time. You write the lines. */
import { useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { drillById } from '../../../core/mix/lessons';
import { sectionDisplayNames } from '../../../core/model';
import { quietName } from '../../../core/page/place';
import { getDb } from '../../../db/client';
import * as repo from '../../../db/repo';
import { LearnPage } from '../../../features/learn/parts';
import { Big, Lyric, Name, Say, Way } from '../../../features/mix/bits';
import { toSong, useMixSong, usePointed } from '../../../features/mix/useMixSong';
import { useMix } from '../../../store/mix';
import { flushSaves, useSong } from '../../../store/song';
import { toast } from '../../../ui/Dialogs';
import { FONT_FAMILIES } from '../../../ui/fontFamilies';
import { Button } from '../../../ui/kit';
import { Pressable, Rise } from '../../../ui/motion';
import { space, TAP, useTheme } from '../../../ui/theme';

export default function Coach() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { doc, mix, heart, notes, note } = useMixSong(id);
  const [choosing, setChoosing] = useState(false);
  const [more, setMore] = useState(false);
  const drill = note && drillById(note.drill);
  usePointed(drill?.id);

  const home = `/song/${id}`;
  if (!doc) return <LearnPage title="Coach" testID="coach-mix" home={home}>{null}</LearnPage>;
  if (!mix)
    return (
      <LearnPage title="Coach" testID="coach-mix" home={home}>
        <Say>This song isn’t in a Mix.</Say>
      </LearnPage>
    );
  const names = sectionDisplayNames(doc.sections);

  if (!doc.sections.some((s) => s.lines.some((l) => l.text.trim())))
    return (
      <LearnPage title="Coach" testID="coach-mix" home={home}>
        <Big>Put words to it first</Big>
        <Say>What you sang is safe in this song. Listen back, write down what you hear, even if it’s nonsense. Then come here.</Say>
        <Button kind="primary" title="Back to the page" onPress={() => toSong(id)} style={{ alignSelf: 'flex-start' }} testID="coach-write" />
      </LearnPage>
    );

  if (!heart || choosing) {
    const choose = async (line: { id: string; text: string }) => {
      let raw = mix.raw;
      if (!raw) {
        await flushSaves();
        raw = (await repo.createSnapshot(await getDb(), id, mix.taken ? 'Before the coach' : 'Raw draft'))?.id ?? null;
        if (!raw) return toast('Couldn’t keep a copy of your draft. Try again.');
      }
      useMix.getState().put(id, { heart: { id: line.id, text: line.text.trim() }, raw, seen: [] });
      setChoosing(false);
    };
    return (
      <LearnPage key="heart" title="Coach" testID="coach-mix" home={home}>
        <Big>Which line matters most?</Big>
        <Say>Not the cleverest one. The one you’d miss if it was gone.</Say>
        {doc.sections.map((s, i) =>
          s.lines.some((l) => l.text.trim()) ? (
            <View key={s.id} style={{ marginTop: space.lg }}>
              <Name>{quietName(names[i], s.label)}</Name>
              {s.lines.map((l, k) =>
                l.text.trim() ? (
                  <Pressable key={l.id} onPress={() => void choose(l)} style={{ minHeight: TAP, justifyContent: 'center' }} accessibilityRole="button" testID={`heart-${i}-${k}`}>
                    <Text style={{ color: l.id === heart?.id ? t.accent : t.text, fontFamily: FONT_FAMILIES.display.regular, fontSize: 21, lineHeight: 30 }}>{l.text}</Text>
                  </Pressable>
                ) : null
              )}
            </View>
          ) : null
        )}
      </LearnPage>
    );
  }

  const spot = note && doc.sections.flatMap((s) => s.lines).find((l) => l.id === note.lineId);
  const write = () => {
    const l = spot ?? heart;
    useSong.getState().requestFocus(l.id, l.text.length);
    toSong(id);
  };
  return (
    <LearnPage key="notes" title="Coach" testID="coach-mix" home={home}>
      {note ? (
        <Rise key={note.id + note.found} from={8} style={{ gap: space.md }} testID={`note-${note.id}`}>
          <Name>{note.keep ? `${note.where} · keep this` : note.where}</Name>
          <Lyric testID="note-line">{spot?.text.trim()}</Lyric>
          <Say bright testID="note-found">{note.found}</Say>
          <Say>{note.feel}</Say>
          <Text style={{ color: t.text, fontFamily: FONT_FAMILIES.display.regular, fontSize: 23, lineHeight: 33, marginTop: space.sm }} testID="note-ask">
            {note.ask}
          </Text>
          <Button kind="primary" title="Try it on the page" onPress={write} style={{ minHeight: 56, marginTop: space.md }} testID="coach-write" />
          <Way onPress={() => useMix.getState().put(id, { seen: [...mix.seen, note.id] })} testID="coach-keep">Keep it as it is. What else?</Way>
        </Rise>
      ) : (
        <View style={{ gap: space.md }} testID="coach-over">
          <Big>{notes.length || mix.seen.length ? 'That’s all I can measure' : 'Nothing to point at'}</Big>
          <Say>I can count what comes back and what changes. I can’t tell you if it’s moving. Sing it to someone once, then ask which line they remember.</Say>
          <Lyric testID="note-line">{heart.text}</Lyric>
          <Say>If it’s that one, it’s working.</Say>
          <Button kind="primary" title="Compare with how it was" onPress={() => router.push(`/mix/compare/${id}` as never)} style={{ minHeight: 56 }} testID="coach-compare" />
        </View>
      )}
      <View style={{ marginTop: space.lg }}>
        <Way onPress={() => router.push(`/mix/ai/${id}` as never)} testID="coach-ai">Take it to your AI app</Way>
        {note && <Way onPress={() => router.push(`/mix/compare/${id}` as never)} testID="coach-compare">I’m done. Compare the two versions</Way>}
        {!note && <Way onPress={() => router.push(`/mix/look/${id}` as never)} testID="coach-look">Look at the whole song</Way>}
        {!more && <Way onPress={() => setMore(true)} testID="coach-more">Something else</Way>}
        {more && note && <Way onPress={() => router.push(`/mix/look/${id}` as never)} testID="coach-look">Look at the whole song</Way>}
        {more && note && <Way onPress={() => router.push(`/learn/lesson/${note.lesson}?at=${encodeURIComponent(note.see)}` as never)} testID="coach-read">Read why: {note.see.toLowerCase()}</Way>}
        {more && drill && <Way onPress={() => router.push(`/learn/practice/${drill.id}` as never)} testID="coach-drill">Practice this: {drill.title.toLowerCase()}</Way>}
        {more && <Way onPress={() => (useMix.getState().put(id, { done: 1 }), toSong(id))} testID="coach-leave">Stop here and leave the song as it is</Way>}
        {more && <Way onPress={() => setChoosing(true)} testID="coach-heart">Another line matters more</Way>}
      </View>
    </LearnPage>
  );
}
