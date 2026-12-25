/** Daily review: ten questions from what you missed and what you know. */
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { stopPhrase } from '../../audio/live';
import { questionPhrase, type DrillItem } from '../../core/studio/drills';
import { streak } from '../../core/studio/progress';
import { answerReview, askKey, currentKey, reviewDone, reviewPlan, startReview, tomorrow, type Asked, type Review as Session } from '../../core/studio/review';
import { EarQuestion } from '../../features/learn/EarQuestion';
import { Dots, hear, LearnPage } from '../../features/learn/parts';
import { QuizCard } from '../../features/learn/QuizCard';
import { useStudio } from '../../store/studio';
import { Button, Row } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';

export default function ReviewPage() {
  const t = useTheme();
  const { s, edit } = useStudio();
  const [x, setX] = useState<Session | null>(null);
  const [q, setQ] = useState<Asked | null>(null);
  const [picked, setPicked] = useState<number | DrillItem | null>(null);
  const [redo, setRedo] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const big = (text: string) => (
    <Text style={[{ color: t.text }, displayText(t, 34)]} accessibilityRole="header" testID="review-title">
      {text}
    </Text>
  );
  const say = (text: string) => <Text style={{ color: t.textDim, fontSize: 18, lineHeight: 27 }}>{text}</Text>;

  const ask = (y: Session) => {
    const k = currentKey(y);
    setRedo(y.i >= y.keys.length);
    setPicked(null);
    setQ(k ? askKey(k, useStudio.getState().s) : null);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const start = () => {
    const y = startReview(s);
    setX(y);
    if (y) ask(y);
  };
  const answer = (pick: number | DrillItem, ok: boolean) => {
    if (picked !== null || !x || !q) return;
    const y: Session = JSON.parse(JSON.stringify(x));
    edit((st) => answerReview(y, st, ok, 'ear' in q ? q.ear.level : undefined));
    setX(y);
    setPicked(pick);
    if ('ear' in q && q.ear.drill.paper) hear(questionPhrase(q.ear));
  };

  if (!x) {
    const p = reviewPlan(s);
    const n = p.keys.length;
    const done = reviewDone(s);
    return (
      <LearnPage title="Daily review" testID="review-page">
        {big(done ? 'Done for today' : n ? `${n} question${n === 1 ? '' : 's'}` : 'Nothing to review yet')}
        {n > 0
          ? say(`${p.due ? `${p.due} ${p.due === 1 ? 'is something' : 'are things'} you missed${p.due < n ? `. The other ${n - p.due} go over what you’ve already covered` : ''}.` : 'Nothing you missed is due, so these go over what you’ve already covered.'} Get one right and it waits longer each time. Miss it and it’s back tomorrow.`)
          : say(done ? 'Come back tomorrow, or learn something new.' : 'Answer the questions in a lesson, or do a round of ear training. Whatever you miss comes back here.')}
        <Row style={{ flexWrap: 'wrap' }}>
          {n > 0 ? <Button kind="primary" title={done ? 'Practise more' : 'Start'} onPress={start} testID="review-start" /> : <Button kind="primary" title="Go to lessons" onPress={() => router.replace('/learn' as never)} />}
        </Row>
      </LearnPage>
    );
  }
  if (!q) {
    const soon = tomorrow(s);
    const days = streak(s.days);
    const right = x.res.filter(Boolean).length;
    return (
      <LearnPage title="Daily review" testID="review-page">
        <Dots total={x.keys.length} res={x.res} />
        {big(`${right} out of ${x.res.length}`)}
        {say(`${x.missed.length ? 'You went over every miss once more.' : 'Not a single miss.'} ${soon ? `${soon} question${soon === 1 ? '' : 's'} will be waiting tomorrow.` : 'Nothing you missed is due tomorrow.'}${days > 1 ? ` That’s ${days} days in a row.` : ''}`)}
        <Row>
          <Button kind="primary" title="Back to lessons" onPress={() => router.replace('/learn' as never)} testID="review-out" />
        </Row>
      </LearnPage>
    );
  }
  return (
    <LearnPage title="Daily review" testID="review-page" scroll={scroll}>
      <Dots total={x.keys.length} res={x.res} />
      <Text style={{ color: t.textDim, fontSize: font.body }}>
        {redo ? 'Once more. ' : ''}
        {'ear' in q ? `Ear training: ${q.ear.drill.name}` : `Lesson: ${q.lesson.t}`}
      </Text>
      {'ear' in q ? (
        <>
          <Text style={[{ color: t.text }, displayText(t, 26)]} accessibilityRole="header">
            {q.ear.drill.ask}
          </Text>
          <EarQuestion q={q.ear} mine={picked as DrillItem | null} onAnswer={(it) => answer(it, it.id === q.ear.it.id)} />
        </>
      ) : (
        <QuizCard
          q={q.quiz}
          picked={picked as number | null}
          onPick={(i) => answer(i, i === q.quiz[2])}
          onSee={(h) => router.push({ pathname: '/learn/lesson/[id]', params: { id: q.lesson.id, at: h } } as never)}
          testID="review-q"
        />
      )}
      {picked !== null && (
        <Button
          kind="primary"
          title={currentKey(x) ? 'Next' : 'See results'}
          onPress={() => {
            stopPhrase();
            ask(x);
          }}
          style={{ marginTop: space.sm }}
          testID="review-next"
        />
      )}
    </LearnPage>
  );
}
