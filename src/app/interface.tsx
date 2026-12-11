/**
 * Settings → Interface: every screen's buttons, tools and tabs in one place.
 * Turn each on or off and change its order; whatever is off waits under that
 * screen's "More". Calm (essentials only) is the default.
 */
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SLOT_IDS, defaultModules, everythingSlot } from '../core/ui/modules';
import { useSettings } from '../store/settings';
import { Button, IconButton, ListItem, Row, pageStyle } from '../ui/kit';
import { ModuleEditor } from '../ui/modules';
import { displayText, font, space, TAP, useTheme } from '../ui/theme';

export default function Interface() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const set = useSettings((s) => s.set);
  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]}>
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Text style={[{ flex: 1, color: t.text }, displayText(t, font.title + 2)]} accessibilityRole="header">
          Interface
        </Text>
      </Row>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 60 + insets.bottom, gap: space.md }} testID="interface-page">
        <Text style={{ color: t.textDim, fontSize: font.small }}>
          Choose what each screen shows and in what order. Anything you turn off is still one tap away under that screen's "More".
        </Text>
        <Row style={{ flexWrap: 'wrap' }}>
          <Button compact title="Calm everywhere" icon="leaf-outline" onPress={() => set({ modules: defaultModules() })} testID="calm-all" />
          <Button compact kind="ghost" title="Show everything" onPress={() => set({ modules: Object.fromEntries(SLOT_IDS.map((x) => [x, everythingSlot(x)])) as ReturnType<typeof defaultModules> })} testID="all-all" />
        </Row>
        <View style={{ marginHorizontal: -space.lg }}>
          <ListItem icon="home-outline" title="Home blocks" subtitle="Arrange Home from its own Customise button" onPress={() => router.push('/home')} testID="interface-home" />
        </View>
        <ModuleEditor slots={SLOT_IDS} />
      </ScrollView>
    </View>
  );
}
