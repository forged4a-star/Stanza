/** A lesson, read top to bottom, with a check at the end. */
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LESSONS, UNITS, type Lesson } from '../../../core/studio/content';
import { finishLesson, missLesson } from '../../../core/studio/review';
import { LessonBlock } from '../../../features/learn/LessonBlock';
import { LearnPage, Rich } from '../../../features/learn/parts';
import { QuizCard } from '../../../features/learn/QuizCard';
import { useStudio } from '../../../store/studio';
import { Button, Row } from '../../../ui/kit';
import { displayText, font, space, useTheme } from '../../../ui/theme';

export default function LessonRoute() {
  const { id, at } = useLocalSearchParams<{ id: string; at?: string }>();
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
  const [asking, setAsking] = useState(L.quiz.map((_, i) => i));
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [missed, setMissed] = useState<number[] | null>(null);
  const see = (h: string) => scroll.current?.scrollTo({ y: Math.max(0, (spots.current[h] ?? 0) - 12), animated: true });
  const miss = (q: Lesson['quiz'][number]) => edit((s) => missLesson(s, L.id, q));

  const pick = (i: number, o: number) => {
    const all = { ...picks, [i]: o };
    setPicks(all);
    if (o !== L.quiz[i][2]) miss(L.quiz[i]);
    if (L.quiz.every((_, k) => all[k] !== undefined)) {
      const answers = new Map(L.quiz.map((q, k) => [k, all[k] === q[2]]));
      setMissed(L.quiz.map((_, k) => k).filter((k) => !answers.get(k)));
      edit((s) => void finishLesson(s, L, answers));
    }
  };
  const again = () => {
    setAsking(missed!);
    setPicks((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !missed!.includes(Number(k)))));
    setMissed(null);
  };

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
      <Text style={[{ color: t.text, marginTop: space.xl }, displayText(t, 25)]} accessibilityRole="header">
        Check yourself
      </Text>
      <Text style={{ color: t.textDim, fontSize: font.body }}>Get them all right and the lesson is marked as finished.</Text>
      {asking.map((i) => (
        <QuizCard key={i} q={L.quiz[i]} picked={picks[i] ?? null} onPick={(o) => pick(i, o)} onSee={see} testID={`quiz-${i}`} />
      ))}
      {missed && (
        <View style={{ gap: space.sm }} accessibilityLiveRegion="polite" testID="lesson-result">
          <Text style={[{ color: t.text }, displayText(t, 24)]}>{missed.length ? `${L.quiz.length - missed.length} of ${L.quiz.length} right` : 'All right. This lesson is finished.'}</Text>
          {missed.length > 0 && (
            <>
              <Text style={{ color: t.textDim, fontSize: font.body }}>{missed.length > 1 ? 'Read the explanations, then try those again. They will also come back in your daily review.' : 'Read the explanation, then try that one again. It will also come back in your daily review.'}</Text>
              <Button kind="primary" title={missed.length > 1 ? 'Try the missed questions again' : 'Try the missed question again'} onPress={again} style={{ alignSelf: 'flex-start' }} testID="lesson-retry" />
            </>
          )}
        </View>
      )}
      <Row style={{ flexWrap: 'wrap', marginTop: space.lg }}>
        <Button kind={done ? 'plain' : 'primary'} title={done ? 'Finished. Mark as unread' : 'Mark as finished'} onPress={() => edit((s) => void (done ? delete s.done[L.id] : (s.done[L.id] = 1)))} testID="lesson-done" />
        {next && <Button icon="arrow-forward" title={`Next: ${next.t}`} onPress={() => router.replace(`/learn/lesson/${next.id}` as never)} testID="lesson-next" />}
      </Row>
    </LearnPage>
  );
}
