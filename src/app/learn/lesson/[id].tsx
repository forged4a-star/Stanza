/** A lesson, read top to bottom, with a check at the end. */
import { useRef, type ComponentRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LESSONS, UNITS, type Lesson } from '../../../core/studio/content';
import { BAND, bandPart, inPart, neededFor, type BandLesson } from '../../../core/studio/band';
import { missLesson } from '../../../core/studio/review';
import { SONGCRAFT } from '../../../core/studio/songcraft';
import { LessonBlock } from '../../../features/learn/LessonBlock';
import { UsedInBand } from '../../../features/learn/Places';
import { LearnPage, Rich } from '../../../features/learn/parts';
import { CraftLessonPage } from '../../../features/learn/CraftLessonPage';
import { LessonCheck } from '../../../features/learn/LessonCheck';
import { useSpots } from '../../../features/learn/useSpots';
import { useSettings } from '../../../store/settings';
import { useStudio } from '../../../store/studio';
import { Button, Row } from '../../../ui/kit';
import { displayText, font, space, useTheme } from '../../../ui/theme';

export default function LessonRoute() {
  const { id, at } = useLocalSearchParams<{ id: string; at?: string }>();
  const craft = SONGCRAFT.find((l) => l.id === id);
  if (craft) return <CraftLessonPage key={craft.id} L={craft} at={at} />;
  const lesson = LESSONS.find((l) => l.id === id) ?? BAND.find((l) => l.id === id);
  if (!lesson)
    return (
      <LearnPage title="Lesson" testID="lesson-page">
        <Text>That lesson isn’t here.</Text>
      </LearnPage>
    );
  return <LessonPage key={lesson.id} L={lesson} at={at} />;
}

function LessonPage({ L, at }: { L: Lesson | BandLesson; at?: string }) {
  const t = useTheme();
  const done = useStudio((x) => !!x.s.done[L.id]);
  const edit = useStudio((x) => x.edit);
  const part = 'part' in L ? bandPart(L.part) : null;
  const track: Lesson[] = part ? inPart(part.id) : LESSONS;
  // with a filter on Learn, on to the next lesson that player needs
  const plays = useSettings((x) => x.plays);
  const mine = !part && plays ? neededFor(plays).music : track;
  const path = mine.includes(L) ? mine : track;
  const next = path[path.indexOf(L) + 1];
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { mark, see } = useSpots(scroll, at);
  const miss = (q: Lesson['quiz'][number]) => edit((s) => missLesson(s, L.id, q));

  return (
    <LearnPage title={part?.name ?? UNITS[L.u][0]} home={part ? `/learn/band/${part.id}` : undefined} testID="lesson-page" scroll={scroll}>
      <Text style={[{ color: t.text }, displayText(t, 34)]} accessibilityRole="header" testID="lesson-title">
        {L.t}
      </Text>
      <Rich html={L.sum} style={{ color: t.textDim, fontSize: 19 }} />
      {L.pre && (
        <Row style={{ flexWrap: 'wrap' }}>
          <Text style={{ color: t.textDim, fontSize: font.body }}>Builds on</Text>
          {L.pre.map((p) => (
            <Button key={p} compact title={track.find((l) => l.id === p)?.t ?? p} onPress={() => router.push(`/learn/lesson/${p}` as never)} />
          ))}
        </Row>
      )}
      {L.body.map((b, i) => {
        const h = typeof b !== 'object' ? null : 'h' in b ? b.h : 'ex' in b ? 'Worked example' : 'slip' in b ? 'Common mistake' : 'recap' in b ? 'In short' : 'words' in b ? 'Words you’ll meet' : null;
        return (
          <View
            key={i}
            {...(h ? mark(h) : null)}
          >
            <LessonBlock b={b} id={String(i)} onMiss={miss} onSee={see} />
          </View>
        );
      })}
      <LessonCheck L={L} onSee={see} />
      {!part && <UsedInBand id={L.id} />}
      <Row style={{ flexWrap: 'wrap', marginTop: space.lg }}>
        <Button kind={done ? 'plain' : 'primary'} title={done ? 'Finished. Mark as unread' : 'Mark as finished'} onPress={() => edit((s) => void (done ? delete s.done[L.id] : (s.done[L.id] = 1)))} testID="lesson-done" />
        {next && <Button icon="arrow-forward" title={`Next: ${next.t}`} onPress={() => router.replace(`/learn/lesson/${next.id}` as never)} testID="lesson-next" />}
      </Row>
    </LearnPage>
  );
}
