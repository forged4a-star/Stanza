/**
 * Settings → Interface style: every interface style as a small preview.
 * Tapping one applies it at once. Legacy is the app as it was, with its looks.
 */
import { Pressable, ScrollView, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Poster } from '../features/worlds/Poster';
import { useSettings } from '../store/settings';
import { Icon, IconButton, ListItem, Row, pageStyle } from '../ui/kit';
import { PRESETS, type Preset } from '../ui/presets';
import { displayText, font, resolveAppTheme, space, TAP, useIsDark, useTheme, type Theme } from '../ui/theme';
import { toast } from '../ui/Dialogs';

export default function InterfaceStyle() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const current = useSettings((s) => s.preset);
  const cols = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const pick = (p: Preset) => {
    if (p.id === current) return;
    useSettings.getState().set({ preset: p.id, presetNoteSeen: true });
    toast(`${p.name} is on`);
  };
  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="style-page">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} testID="style-back" />
        <Text style={[{ flex: 1, color: t.text }, displayText(t, font.title + 2)]} accessibilityRole="header">
          Interface style
        </Text>
      </Row>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 60 + insets.bottom, gap: space.md, maxWidth: 1000, width: '100%', alignSelf: 'center' }}>
        <Text style={{ color: t.textDim, fontSize: font.small }}>Each style changes colours, type and the shape of the main screens. Every button and tool stays. Switch back any time.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          {PRESETS.map((p) => (
            <Thumb key={p.id} p={p} on={p.id === current} width={`${(100 - (cols - 1) * 3) / cols}%`} onPress={() => pick(p)} />
          ))}
        </View>
        {t.preset.legacy && <ListItem icon="color-palette-outline" title="Looks for Legacy" subtitle="The 32 looks, light or dark, and every tweak" onPress={() => router.push('/appearance')} testID="style-looks" />}
      </ScrollView>
    </View>
  );
}

function Thumb({ p, on, width, onPress }: { p: Preset; on: boolean; width: string; onPress: () => void }) {
  const t = useTheme();
  const look = useSettings((s) => s.look);
  const palette = useSettings((s) => s.palette);
  const dark = useIsDark();
  // Legacy previews the look it would bring back; the others preview themselves
  const pt = resolveAppTheme(p.id, look, p.legacy ? dark : p.dark, {}, palette);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      aria-selected={on}
      accessibilityLabel={`${p.name}${on ? ', in use' : ''}`}
      testID={`preset-${p.id}`}
      style={({ pressed }) => [{ width: width as ViewStyle['width'], gap: 6 }, pressed && { opacity: 0.85 }]}
    >
      <View style={{ borderWidth: on ? 2 : 1, borderColor: on ? t.accent : t.border, borderRadius: t.r.md + 2, padding: 2 }}>
        <Mini t={pt} />
      </View>
      <Row style={{ alignItems: 'center', gap: 6 }}>
        {on && <Icon name="checkmark-circle" size={16} color={t.preset.ink} />}
        <Text style={{ flex: 1, color: t.text, fontSize: font.small + 1, fontWeight: '700' }} numberOfLines={1}>
          {p.name}
        </Text>
      </Row>
      <Text style={{ color: t.textDim, fontSize: font.small - 1 }} numberOfLines={3}>
        {p.blurb}
      </Text>
    </Pressable>
  );
}

/** A tiny screen drawn in the style's own colours and shapes. */
function Mini({ t }: { t: Theme }) {
  const line = (w: string, c = t.textDim) => <View style={{ height: 4, width: w as ViewStyle['width'], backgroundColor: c, borderRadius: t.preset.legacy ? 2 : 0, opacity: 0.8 }} />;
  const edge = t.preset.layout.lists === 'edge';
  return (
    <View style={{ height: 150, backgroundColor: t.bg, borderRadius: t.r.md, overflow: 'hidden' }}>
      {t.preset.layout.worlds === 'posters' ? (
        <Poster t={t} color={t.accent} style={{ height: 56, padding: 6, justifyContent: 'flex-end' }}>
          {line('55%', t.text)}
        </Poster>
      ) : t.preset.layout.worlds === 'editorial' ? (
        <View style={{ margin: 6, height: 44, borderBottomWidth: 1, borderBottomColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[displayText(t, 18), { color: t.textFaint }]}>01</Text>
          {line('55%', t.text)}
        </View>
      ) : t.preset.layout.worlds === 'console' ? (
        <View style={{ margin: 6, height: 44, borderWidth: 1, borderColor: t.preset.ink, padding: 6, gap: 6, justifyContent: 'center' }}>
          {line('50%', t.text)}
          <View style={{ flexDirection: 'row', gap: 2 }}>
            {[1, 1, 1, 1, 1, 0, 0, 0].map((on, i) => (
              <View key={i} style={{ width: 6, height: 4, backgroundColor: on ? t.preset.ink : t.surface2 }} />
            ))}
          </View>
        </View>
      ) : (
        <View style={{ margin: 6, height: 44, borderRadius: t.r.lg, backgroundColor: t.surface, borderWidth: t.preset.line, borderColor: t.border, padding: 6, gap: 4, justifyContent: 'center' }}>
          <View style={{ width: 14, height: 14, borderRadius: t.r.sm, backgroundColor: t.accent }} />
          {line('50%', t.text)}
        </View>
      )}
      {t.preset.layout.worldHome === 'tabs' && (
        <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: t.border }}>
          {[t.preset.spaces.songs, 'transparent', 'transparent', 'transparent'].map((c, i) => (
            <View key={i} style={{ flex: 1, height: 12, borderBottomWidth: 2, borderBottomColor: c }} />
          ))}
        </View>
      )}
      <View style={{ padding: edge ? 0 : 6, gap: edge ? 0 : 5, marginTop: 4 }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={edge ? { paddingHorizontal: 6, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: t.border, gap: 3 } : { padding: 6, borderRadius: t.r.md, backgroundColor: t.surface, gap: 3 }}>
            {line(i === 0 ? '70%' : '58%', t.text)}
            {line('40%')}
          </View>
        ))}
      </View>
      {t.preset.layout.bar === 'floating' && <View style={{ position: 'absolute', left: 8, right: 34, bottom: 8, height: 14, borderRadius: t.r.xl, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }} />}
      <View style={{ position: 'absolute', right: 8, bottom: 8, width: 20, height: 20, borderRadius: t.preset.legacy ? 10 : t.r.sm, backgroundColor: t.accent }} />
    </View>
  );
}
