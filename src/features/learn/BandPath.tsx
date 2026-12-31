/** The Band track on the Learn page: pick what you play, or your own lessons when the filter says what that is. */
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { BAND_LEVELS, BAND_PARTS, bandDone, bandPart, inPart, type BandPartId } from '../../core/studio/band';
import { useStudio } from '../../store/studio';
import { alpha } from '../../ui/color';
import { cardStyle, Icon } from '../../ui/kit';
import { Fill, Pressable } from '../../ui/motion';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { Step } from './Step';

/** One part's lessons, from zero to master class. */
export function PartLevels({ id }: { id: BandPartId }) {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const all = inPart(id);
  const next = all.find((l) => !s.done[l.id]);
  return (
    <>
      {BAND_LEVELS.map(([name, about], u) => {
        const here = all.filter((l) => l.u === u);
        if (!here.length) return null;
        const done = here.filter((l) => s.done[l.id]).length;
        return (
          <View key={name} style={{ marginBottom: space.lg }} testID={`band-level-${u}`}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md }}>
              <Text style={[{ color: t.text, flexShrink: 1 }, displayText(t, 27)]} accessibilityRole="header">
                {name}
              </Text>
              <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>
                {done}/{here.length}
              </Text>
            </View>
            <Text style={{ color: t.textDim, fontSize: 16, lineHeight: 23, marginBottom: space.lg }}>{about}</Text>
            {here.map((l, i) => (
              <Step key={l.id} title={l.t} sub={`${l.mins} min · ${l.sum}`} state={s.done[l.id] ? 'done' : l === next ? 'next' : 'later'} last={i === here.length - 1} onPress={() => router.push(`/learn/lesson/${l.id}` as never)} testID={`lesson-${l.id}`} />
            ))}
          </View>
        );
      })}
    </>
  );
}

function PartCard({ id }: { id: BandPartId }) {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const p = bandPart(id)!;
  const all = inPart(p.id).length;
  const done = bandDone(s, p.id);
  return (
    <Pressable onPress={() => router.push(`/learn/band/${p.id}` as never)} accessibilityRole="button" accessibilityLabel={`${p.name}. ${p.about}. ${done} of ${all} lessons finished`} testID={`band-${p.id}`} style={({ pressed }) => [cardStyle(t, { padded: true }), { flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.lg, borderRadius: t.r.xl, opacity: pressed ? 0.75 : 1 }]}>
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
}

export function BandHome({ plays }: { plays: BandPartId | null }) {
  const t = useTheme();
  const mine = plays && bandPart(plays);
  if (mine)
    return (
      <View style={{ marginTop: space.xl }}>
        <Text style={[{ color: t.text, letterSpacing: -0.5 }, displayText(t, 46), { lineHeight: 50 }]} accessibilityRole="header" testID="band-title">
          {mine.name}
        </Text>
        <Text style={{ color: t.textDim, fontSize: 18, lineHeight: 26, marginBottom: space.lg }}>{mine.about}</Text>
        <PartLevels id={mine.id} />
        <PartCard id="together" />
      </View>
    );
  return (
    <View style={{ gap: space.md, marginTop: space.xl }}>
      <Text style={[{ color: t.text, letterSpacing: -0.5 }, displayText(t, 46), { lineHeight: 50 }]} accessibilityRole="header">
        What do you play?
      </Text>
      <Text style={{ color: t.textDim, fontSize: 18, lineHeight: 26, marginBottom: space.sm }}>Pick your chair. Read a bandmate’s too. It’s the quickest way to play better together.</Text>
      {BAND_PARTS.map((p) => <PartCard key={p.id} id={p.id} />)}
    </View>
  );
}
