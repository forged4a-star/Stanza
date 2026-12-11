/** The one-time "New look" note shown after the update that brought interface styles. */
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { useSettings } from '../../store/settings';
import { Button, Row, cardStyle } from '../../ui/kit';
import { LEGACY_PRESET } from '../../ui/presets';
import { font, space, useTheme } from '../../ui/theme';

/** Once, after the update: say where the old interface went. */
export function PresetNote({ style }: { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const seen = useSettings((s) => s.presetNoteSeen);
  if (seen || t.preset.legacy) return null;
  const done = (patch: object = {}) => useSettings.getState().set({ presetNoteSeen: true, ...patch });
  return (
    <View testID="preset-note" style={[cardStyle(t, { padded: true }), { gap: space.sm, borderColor: t.accent }, style]}>
      <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700' }}>New look</Text>
      <Text style={{ color: t.textDim, fontSize: font.small }}>Prefer the old one? Settings → Interface style → Legacy. Every style we designed is there too.</Text>
      <Row style={{ gap: space.sm }}>
        <Button compact kind="primary" title="Got it" onPress={() => done()} testID="preset-note-ok" />
        <Button compact title="Use Legacy" onPress={() => done({ preset: LEGACY_PRESET })} testID="preset-note-legacy" />
        <Button compact kind="ghost" title="See styles" onPress={() => (done(), router.push('/style'))} testID="preset-note-styles" />
      </Row>
    </View>
  );
}
