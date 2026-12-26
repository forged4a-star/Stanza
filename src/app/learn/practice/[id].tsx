/** One drill: what to make, room to make it, and whether it was hard. */
import { useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { wordsChanged } from '../../../core/mix/coach';
import { drillById, type Drill } from '../../../core/mix/lessons';
import { countToday } from '../../../core/studio/review';
import { getDb } from '../../../db/client';
import * as repo from '../../../db/repo';
import { LearnPage } from '../../../features/learn/parts';
import { Big, Name, Say, Way } from '../../../features/mix/bits';
import { useMix } from '../../../store/mix';
import { useStudio } from '../../../store/studio';
import { currentWorldId } from '../../../store/world';
import { toast } from '../../../ui/Dialogs';
import { FONT_FAMILIES } from '../../../ui/fontFamilies';
import { Button, Field, Row } from '../../../ui/kit';
import { space, useTheme } from '../../../ui/theme';

export default function DrillRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const d = drillById(id);
  if (!d)
    return (
      <LearnPage title="Practice" testID="drill-page" home="/learn/practice">
        <Say>That drill isn’t here.</Say>
      </LearnPage>
    );
  return <DrillPage key={d.id} d={d} />;
}

const NONE: string[] = [];

function DrillPage({ d }: { d: Drill }) {
  const t = useTheme();
  const saved = useMix((s) => s.boxes[d.id] ?? NONE);
  const write = useMix((s) => s.write);
  const edit = useStudio((x) => x.edit);
  const [over, setOver] = useState(false);
  const [kept, setKept] = useState(false);
  const text = d.boxes.map((_, i) => saved[i] ?? '');
  const put = (i: number, v: string) => write(d.id, text.map((x, k) => (k === i ? v : x)));
  const ready = text.every((x) => x.trim());
  const off = d.oneWord ? wordsChanged(text[d.oneWord[0]], text[d.oneWord[1]]) : 0;

  const finish = (hard: 0 | 1) => {
    edit((s) => {
      s.prac[d.id] = { n: (s.prac[d.id]?.n ?? 0) + 1, t: Date.now(), hard };
      countToday(s);
    });
    setOver(true);
  };
  const keep = async () => {
    await repo.addIdea(await getDb(), 'text', text.map((x) => x.trim()).join('\n\n'), null, currentWorldId());
    setKept(true);
    toast('Kept in Loose ideas.');
  };
  const again = () => {
    write(d.id, []);
    setOver(false);
    setKept(false);
  };

  return (
    <LearnPage title="Practice" testID="drill-page" home="/learn/practice">
      <Big>{d.title}</Big>
      <Say bright>{d.ask}</Say>
      <View style={{ gap: space.lg, marginTop: space.lg }}>
        {d.boxes.map((b, i) => (
          <View key={b.label} style={{ gap: 6 }}>
            <Name>{b.label}</Name>
            <Field
              value={text[i]}
              onChangeText={(v) => put(i, v)}
              onFocus={() => b.like !== undefined && !text[i] && text[b.like].trim() && put(i, text[b.like])}
              placeholder={b.hint}
              accessibilityLabel={b.label}
              multiline
              scrollEnabled={false}
              style={{ fontFamily: FONT_FAMILIES.display.regular, fontSize: 20, lineHeight: 30, minHeight: 64, paddingVertical: 14, textAlignVertical: 'top' }}
              testID={`drill-box-${i}`}
            />
          </View>
        ))}
      </View>
      {d.oneWord && ready && (
        <Text style={{ color: off === 1 ? t.ok : t.textDim, fontSize: 17, lineHeight: 25 }} accessibilityLiveRegion="polite" testID="drill-count">
          {off === 0 ? 'They’re the same so far. Change one word.' : off === 1 ? 'One word. Now sing them both and listen to what it does.' : `${off} words are different. Can one of them do it alone?`}
        </Text>
      )}
      {!over ? (
        <View style={{ gap: space.md, marginTop: space.lg, opacity: ready ? 1 : 0.5 }}>
          <Say>Sing what you made, out loud. How was it to write?</Say>
          <Row style={{ flexWrap: 'wrap' }}>
            <Button title="It came easily" disabled={!ready} onPress={() => finish(0)} testID="drill-easy" />
            <Button title="It was hard" disabled={!ready} onPress={() => finish(1)} testID="drill-hard" />
          </Row>
        </View>
      ) : (
        <View style={{ marginTop: space.lg }} testID="drill-over">
          <Say>{useStudio.getState().s.prac[d.id]?.hard ? 'Good. The hard ones are where you grow. This comes back first next time.' : 'Good. Try writing a song with it.'}</Say>
          {!kept && <Way onPress={() => void keep()} testID="drill-keep">Keep the words in Loose ideas</Way>}
          <Way onPress={again} testID="drill-again">Clear it and do it again</Way>
          <Way onPress={() => router.push(`/mix/${d.lesson}` as never)} testID="drill-mix">Write a song with it</Way>
        </View>
      )}
      <Way onPress={() => router.push(`/learn/lesson/${d.lesson}` as never)} testID="drill-lesson">Read the lesson</Way>
    </LearnPage>
  );
}
