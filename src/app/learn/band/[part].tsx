/** One chair in the band: its lessons, in order. */
import { Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { bandPart } from '../../../core/studio/band';
import { PartLevels } from '../../../features/learn/BandPath';
import { LearnPage } from '../../../features/learn/parts';
import { displayText, space, useTheme } from '../../../ui/theme';

export default function BandPartPage() {
  const t = useTheme();
  const { part: id } = useLocalSearchParams<{ part: string }>();
  const part = bandPart(id);
  return (
    <LearnPage title="Band" testID="band-page" home="/learn?track=band">
      <Text style={[{ color: t.text, letterSpacing: -0.5 }, displayText(t, 46), { lineHeight: 50 }]} accessibilityRole="header" testID="band-title">
        {part?.name ?? 'That part isn’t here'}
      </Text>
      {part && <Text style={{ color: t.textDim, fontSize: 18, lineHeight: 26, marginBottom: space.lg }}>{part.about}</Text>}
      {part && <PartLevels id={part.id} />}
    </LearnPage>
  );
}
