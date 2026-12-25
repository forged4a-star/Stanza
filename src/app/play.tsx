/** Play: the piano, with chords, scales and a loop to play along to. */
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { stopTransport } from '../audio/engine';
import { stopLoop, stopPhrase } from '../audio/live';
import { ChordsTab } from '../features/play/ChordsTab';
import { GridTab } from '../features/play/GridTab';
import { ScaleTab } from '../features/play/ScaleTab';
import { IconButton, pageStyle, Row, Segmented } from '../ui/kit';
import { displayText, space, useTheme } from '../ui/theme';

type Tab = 'chords' | 'scale' | 'loop';

export default function Play() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { tab: want } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(want === 'scale' || want === 'loop' ? want : 'chords');
  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="play-page">
      <Row style={{ paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} testID="play-back" />
        <Text style={[{ color: t.text, flex: 1 }, displayText(t, 28)]} accessibilityRole="header">
          Play
        </Text>
      </Row>
      <View style={{ paddingHorizontal: space.lg, maxWidth: 820, width: '100%', alignSelf: 'center' }}>
        <Segmented
          value={tab}
          onChange={(v) => {
            stopTransport();
            stopLoop();
            stopPhrase();
            setTab(v);
          }}
          options={[
            { value: 'chords', label: 'Chords' },
            { value: 'scale', label: 'Scales' },
            { value: 'loop', label: 'Loop' },
          ]}
          testID="play-tabs"
        />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl, maxWidth: 820, width: '100%', alignSelf: 'center' }} testID="play-scroll">
        {tab === 'chords' && <ChordsTab />}
        {tab === 'scale' && <ScaleTab />}
        {tab === 'loop' && <GridTab />}
      </ScrollView>
    </View>
  );
}
