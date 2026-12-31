/** One chair in the band: its lessons, in order. */
import { Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { BAND, bandPart, inPart } from '../../../core/studio/band';
import { LearnPage } from '../../../features/learn/parts';
import { Step } from '../../../features/learn/Step';
import { useStudio } from '../../../store/studio';
import { displayText, space, useTheme } from '../../../ui/theme';

export default function BandPartPage() {
  const t = useTheme();
  const { part: id } = useLocalSearchParams<{ part: string }>();
  const s = useStudio((x) => x.s);
  const part = bandPart(id);
  const all = part ? inPart(part.id) : BAND.slice(0, 0);
  const next = all.find((l) => !s.done[l.id]);
  return (
    <LearnPage title="Band" testID="band-page" home="/learn?track=band">
      <Text style={[{ color: t.text, letterSpacing: -0.5 }, displayText(t, 46), { lineHeight: 50 }]} accessibilityRole="header" testID="band-title">
        {part?.name ?? 'That part isn’t here'}
      </Text>
      {part && <Text style={{ color: t.textDim, fontSize: 18, lineHeight: 26, marginBottom: space.lg }}>{part.about}</Text>}
      {all.map((l, i) => (
        <Step key={l.id} title={l.t} sub={`${l.mins} min · ${l.sum}`} state={s.done[l.id] ? 'done' : l === next ? 'next' : 'later'} last={i === all.length - 1} onPress={() => router.push(`/learn/lesson/${l.id}` as never)} testID={`lesson-${l.id}`} />
      ))}
    </LearnPage>
  );
}
