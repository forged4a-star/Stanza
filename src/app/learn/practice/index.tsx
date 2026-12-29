/** Practice: small things to make, the ones you need first. */
import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { drillOrder } from '../../../core/mix/lessons';
import { LearnPage } from '../../../features/learn/parts';
import { Big, Say, Way } from '../../../features/mix/bits';
import { useStudio } from '../../../store/studio';
import { Pressable } from '../../../ui/motion';
import { displayText, font, space, useTheme } from '../../../ui/theme';

/** how many to show before you ask for the rest */
const FEW = 4;

export default function Practice() {
  const [all, setAll] = useState(false);
  const t = useTheme();
  const prac = useStudio((x) => x.s.prac);
  const drills = drillOrder(prac);
  return (
    <LearnPage title="Practice" testID="practice-page" home="/learn?track=songwriting">
      <Big>Make something small</Big>
      <Say>A few minutes each. What was hard comes back first.</Say>
      <View style={{ marginTop: space.lg }}>
        {(all ? drills : drills.slice(0, FEW)).map((d) => {
          const p = prac[d.id];
          return (
            <Pressable key={d.id} onPress={() => router.push(`/learn/practice/${d.id}` as never)} style={{ minHeight: 84, justifyContent: 'center' }} accessibilityRole="button" testID={`practice-${d.id}`}>
              <Text style={[{ color: t.text }, displayText(t, 24)]}>{d.title}</Text>
              <Text style={{ color: p?.hard ? t.accent : t.textDim, fontSize: font.body, lineHeight: 23 }}>
                {d.mins} minutes{p?.hard ? (p.n ? ' · hard last time' : ' · your coach pointed here') : p?.n ? ` · done ${p.n === 1 ? 'once' : `${p.n} times`}` : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {!all && <Way onPress={() => setAll(true)} testID="practice-all">{`All ${drills.length} of them`}</Way>}
    </LearnPage>
  );
}
