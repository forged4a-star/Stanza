/** The questions at the end of a lesson. All right finishes it; a miss can be tried again and comes back in the daily review. */
import { useState } from 'react';
import { Text, View } from 'react-native';
import type { Quiz } from '../../core/studio/content';
import { finishLesson, missLesson } from '../../core/studio/review';
import { useStudio } from '../../store/studio';
import { Button } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { QuizCard } from './QuizCard';

export function LessonCheck({ L, onSee }: { L: { id: string; quiz: Quiz[] }; onSee?: (heading: string) => void }) {
  const t = useTheme();
  const edit = useStudio((x) => x.edit);
  const [asking, setAsking] = useState(L.quiz.map((_, i) => i));
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [missed, setMissed] = useState<number[] | null>(null);
  const pick = (i: number, o: number) => {
    const all = { ...picks, [i]: o };
    setPicks(all);
    if (o !== L.quiz[i][2]) edit((s) => missLesson(s, L.id, L.quiz[i]));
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
    <>
        <Text style={[{ color: t.text, marginTop: space.xl }, displayText(t, 25)]} accessibilityRole="header">
          Check yourself
        </Text>
        <Text style={{ color: t.textDim, fontSize: font.body }}>Get them all right and the lesson is marked as finished.</Text>
        {asking.map((i) => (
          <QuizCard key={i} q={L.quiz[i]} picked={picks[i] ?? null} onPick={(o) => pick(i, o)} onSee={onSee} testID={`quiz-${i}`} />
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
    </>
  );
}
