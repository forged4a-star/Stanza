/** The Band track on the Learn page: pick what you play. */
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { BAND_PARTS, bandDone, inPart } from '../../core/studio/band';
import { useStudio } from '../../store/studio';
import { alpha } from '../../ui/color';
import { cardStyle, Icon } from '../../ui/kit';
import { Fill, Pressable } from '../../ui/motion';
import { displayText, font, space, useTheme } from '../../ui/theme';

export function BandHome() {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  return (
    <View style={{ gap: space.md, marginTop: space.xl }}>
      <Text style={[{ color: t.text, letterSpacing: -0.5 }, displayText(t, 46), { lineHeight: 50 }]} accessibilityRole="header">
        What do you play?
      </Text>
      <Text style={{ color: t.textDim, fontSize: 18, lineHeight: 26, marginBottom: space.sm }}>Pick your chair. Read a bandmate’s too. It’s the quickest way to play better together.</Text>
      {BAND_PARTS.map((p) => {
        const all = inPart(p.id).length;
        const done = bandDone(s, p.id);
        return (
          <Pressable key={p.id} onPress={() => router.push(`/learn/band/${p.id}` as never)} accessibilityRole="button" accessibilityLabel={`${p.name}. ${p.about}. ${done} of ${all} lessons finished`} testID={`band-${p.id}`} style={({ pressed }) => [cardStyle(t, { padded: true }), { flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.lg, borderRadius: t.r.xl, opacity: pressed ? 0.75 : 1 }]}>
            <Icon name={p.icon as never} size={26} color={t.accent} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[{ color: t.text }, displayText(t, 23)]}>{p.name}</Text>
              <Text style={{ color: t.textDim, fontSize: font.small + 1, lineHeight: 20 }}>{p.about}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: 4 }}>
                <Fill value={done / all} color={t.accent} track={alpha(t.text, 0.12)} height={4} style={{ flex: 1 }} />
                <Text style={{ color: t.textDim, fontSize: font.small }}>
                  {done}/{all}
                </Text>
              </View>
            </View>
            <Icon name="chevron-forward" size={20} color={t.textDim} />
          </Pressable>
        );
      })}
    </View>
  );
}
