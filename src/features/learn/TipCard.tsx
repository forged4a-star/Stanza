import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { linkTo, plain, TIPS } from '../../core/studio/content';
import { Plan } from '../../core/studio/plan';
import { hearPhrase } from '../../core/studio/phrase';
import { Button, cardStyle, Row } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { hear, Rich } from './parts';

export const todaysTip = () => TIPS[(Plan.day() * 7) % TIPS.length];

export function TipCard({ tip, today, children }: { tip: (typeof TIPS)[number]; today?: boolean; children?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={[cardStyle(t, { padded: true }), { gap: space.md, padding: space.lg, borderRadius: t.r.xl }]} testID={today ? 'tip-today' : undefined}>
      <Text style={{ color: t.accent, fontSize: font.small, fontWeight: '700' }}>{today ? 'Today’s tip' : tip[0]}</Text>
      <Text style={[{ color: t.text }, displayText(t, 19)]}>{plain(tip[1])}</Text>
      <Rich html={tip[2]} style={{ fontSize: 16, lineHeight: 24 }} />
      {(tip[3] || tip[4] || children) && (
        <Row style={{ flexWrap: 'wrap' }}>
          {tip[3] && <Button compact icon="play" title={`Hear it: ${plain(tip[3][0])}`} onPress={() => hear(hearPhrase(tip[3]![1], tip[3]![2]))} />}
          {tip[4] && <Button compact icon="arrow-forward" title={plain(tip[4][1])} onPress={() => router.push(linkTo(tip[4]![0]) as never)} />}
          {children}
        </Row>
      )}
    </View>
  );
}
