/** An ear or reading question with its answers, picture and explanation. Used by the exercises and the daily review. */
import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { answerPhrase, barItems, questionPhrase, questionStaff, whyRight, whyWrong, type DrillItem, type Question } from '../../core/studio/drills';
import { T, type Spelled } from '../../core/studio/theory';
import { Button, Row } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';
import { usePiano } from '../piano/store';
import { Staff } from '../studio/Staff';
import { hear, Option, Rich } from './parts';

export const helpFor = (q: Question): [string, () => void] | null => (q.drill.alt ? [q.drill.alt[0], () => hear(q.drill.alt![1](q.notes))] : q.drill.ref ? ['Hear home note', () => hear(q.drill.home!(q.c))] : null);

export function EarQuestion({ q, mine, onAnswer }: { q: Question; mine: DrillItem | null; onAnswer: (it: DrillItem) => void }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const told = mine !== null;
  const rhythm = q.drill.custom === 'rhythm';
  const wide = Math.min(width, 720) - space.lg * 2;
  const paper = !!q.drill.face;
  const staff = useMemo(() => (paper || (told && !rhythm) ? questionStaff(q) : null), [q, told]);
  const help = helpFor(q);
  const short = !told && q.items.length > 4 && q.items.every((i) => !i.bar && !i.sub && i.label.length < 4);

  useEffect(() => {
    if (!paper) hear(questionPhrase(q));
    return () => usePiano.setState({ glow: [] });
  }, [q]);
  useEffect(() => {
    if (told && q.drill.id !== 'progs' && !rhythm) usePiano.setState({ last: (q.notes.flat() as Spelled[]).map(T.midi) });
  }, [told]);

  const ok = mine?.id === q.it.id;
  return (
    <View style={{ gap: space.md }}>
      {(!paper || told) && (
        <Row style={{ flexWrap: 'wrap' }}>
          <Button icon="volume-high-outline" title={paper ? 'Hear it' : 'Hear it again'} onPress={() => hear(questionPhrase(q, 'again'))} testID="ear-again" />
          {help && <Button kind="ghost" title={help[0]} onPress={help[1]} testID="ear-help" />}
        </Row>
      )}
      {staff && (
        <View style={{ alignItems: 'center' }}>
          <Staff opts={staff} height={paper ? 130 : 100} maxWidth={wide} testID="ear-staff" />
        </View>
      )}
      <View style={short ? styles.grid : { gap: space.sm }} testID="ear-answers">
        {q.items.map((it, i) => (
          <View key={it.id} style={short ? { flexBasis: 76, flexGrow: 1 } : null}>
            <Option label={it.bar ? `Rhythm ${i + 1}` : it.label} sub={it.sub} state={!told ? 'open' : it.id === q.it.id ? 'right' : it.id === mine.id ? 'wrong' : 'other'} onPress={() => onAnswer(it)} testID={`ear-${i}`}>
              {it.bar ? <Staff opts={{ time: [4, 4], items: [...barItems(it.bar), { end: 1 }], title: `Rhythm ${i + 1}` }} height={74} maxWidth={wide - 80} /> : undefined}
            </Option>
          </View>
        ))}
      </View>
      {told && (
        <View style={{ gap: space.sm }} accessibilityLiveRegion="polite" testID="ear-why">
          {!ok && (
            <>
              <Text style={{ color: t.danger, fontWeight: '700', fontSize: font.body }}>{rhythm ? 'Your pick' : `Your pick, ${mine.label}`}</Text>
              <Rich html={whyWrong(q, mine)} style={{ fontSize: 16, lineHeight: 24 }} />
            </>
          )}
          {!(rhythm && !ok) && (
            <>
              <Text style={{ color: t.ok, fontWeight: '700', fontSize: font.body }}>{rhythm ? 'Right' : `The answer: ${q.it.label}`}</Text>
              <Rich html={whyRight(q)} style={{ fontSize: 16, lineHeight: 24 }} />
            </>
          )}
          {!ok && (
            <Row style={{ flexWrap: 'wrap' }}>
              {q.drill.walk && <Button compact title="Walk it home" onPress={() => hear(q.drill.walk!(q.it, q.c))} />}
              <Button compact icon="play" title={rhythm ? 'Hear the right bar' : `Hear ${q.it.label}`} onPress={() => hear(answerPhrase(q, q.it))} testID="hear-right" />
              <Button compact icon="play" title={rhythm ? 'Hear your pick' : `Hear ${mine.label}`} onPress={() => hear(answerPhrase(q, mine))} testID="hear-mine" />
            </Row>
          )}
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } });
