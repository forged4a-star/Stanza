/** A lesson, read top to bottom, with a check at the end. */
import { useRef, type ComponentRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LESSONS, UNITS, type Lesson } from '../../../core/studio/content';
import { missLesson } from '../../../core/studio/review';
import { SONGCRAFT } from '../../../core/studio/songcraft';
import { LessonBlock } from '../../../features/learn/LessonBlock';
import { LearnPage, Rich } from '../../../features/learn/parts';
import { CraftLessonPage } from '../../../features/learn/CraftLessonPage';
import { LessonCheck } from '../../../features/learn/LessonCheck';
import { useStudio } from '../../../store/studio';
import { Button, Row } from '../../../ui/kit';
import { displayText, font, space, useTheme } from '../../../ui/theme';

export default function LessonRoute() {
  const { id, at } = useLocalSearchParams<{ id: string; at?: string }>();
  const craft = SONGCRAFT.find((l) => l.id === id);
  if (craft) return <CraftLessonPage key={craft.id} L={craft} />;
  const lesson = LESSONS.find((l) => l.id === id);
  if (!lesson)
    return (
      <LearnPage title="Lesson" testID="lesson-page">
        <Text>That lesson isn’t here.</Text>
      </LearnPage>
    );
  return <LessonPage key={lesson.id} L={lesson} at={at} />;
}

function LessonPage({ L, at }: { L: Lesson; at?: string }) {
  const t = useTheme();
  const done = useStudio((x) => !!x.s.done[L.id]);
  const edit = useStudio((x) => x.edit);
  const next = LESSONS[LESSONS.indexOf(L) + 1];
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const spots = useRef<Record<string, number>>({});
  const jumped = useRef(false);
  const see = (h: string) => scroll.current?.scrollTo({ y: Math.max(0, (spots.current[h] ?? 0) - 12), animated: true });
  const miss = (q: Lesson['quiz'][number]) => edit((s) => missLesson(s, L.id, q));

  return (
    <LearnPage title={UNITS[L.u][0]} testID="lesson-page" scroll={scroll}>
      <Text style={[{ color: t.text }, displayText(t, 34)]} accessibilityRole="header" testID="lesson-title">
        {L.t}
      </Text>
      <Rich html={L.sum} style={{ color: t.textDim, fontSize: 19 }} />
      {L.pre && (
        <Row style={{ flexWrap: 'wrap' }}>
          <Text style={{ color: t.textDim, fontSize: font.body }}>Builds on</Text>
          {L.pre.map((p) => (
            <Button key={p} compact title={LESSONS.find((l) => l.id === p)?.t ?? p} onPress={() => router.push(`/learn/lesson/${p}` as never)} />
          ))}
        </Row>
      )}
      {L.body.map((b, i) => {
        const h = typeof b !== 'object' ? null : 'h' in b ? b.h : 'ex' in b ? 'Worked example' : 'slip' in b ? 'Common mistake' : 'recap' in b ? 'In short' : 'words' in b ? 'Words you’ll meet' : null;
        return (
          <View
            key={i}
            onLayout={(e) => {
              if (!h) return;
              spots.current[h] ??= e.nativeEvent.layout.y;
              if (h === at && !jumped.current) {
                jumped.current = true;
                setTimeout(() => see(h), 60);
              }
            }}
          >
            <LessonBlock b={b} id={String(i)} onMiss={miss} onSee={see} />
          </View>
        );
      })}
      <LessonCheck L={L} onSee={see} />
      <Row style={{ flexWrap: 'wrap', marginTop: space.lg }}>
        <Button kind={done ? 'plain' : 'primary'} title={done ? 'Finished. Mark as unread' : 'Mark as finished'} onPress={() => edit((s) => void (done ? delete s.done[L.id] : (s.done[L.id] = 1)))} testID="lesson-done" />
        {next && <Button icon="arrow-forward" title={`Next: ${next.t}`} onPress={() => router.replace(`/learn/lesson/${next.id}` as never)} testID="lesson-next" />}
      </Row>
    </LearnPage>
  );
}
