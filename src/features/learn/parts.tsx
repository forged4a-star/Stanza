/** Pieces every Learn page is made of. */
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { useCallback } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { playPhrase, stopPhrase } from '../../audio/live';
import { rich } from '../../core/studio/content';
import type { Phrase } from '../../core/studio/phrase';
import { Icon, IconButton, pageStyle, Row } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { Pressable } from 'react-native';
import { usePiano } from '../piano/store';

/** Play it, light it on the piano if that is open, and say which staff note is sounding. */
export function hear(p: Phrase, onStep?: (i: number | null) => void) {
  playPhrase(p, {
    onEvent: (e) => {
      if (e.drum) return;
      usePiano.setState({ glow: e.m ?? [] });
      onStep?.(e.i ?? null);
    },
    onEnd: () => {
      usePiano.setState({ glow: [] });
      onStep?.(null);
    },
  });
}

export function Rich({ html, style, testID }: { html: string; style?: TextStyle; testID?: string }) {
  const t = useTheme();
  return (
    <Text style={[{ color: t.text, fontSize: 17, lineHeight: 26 }, style]} testID={testID}>
      {rich(html).map((r, i) => (
        <Text key={i} style={{ fontWeight: r.bold ? '700' : undefined, fontStyle: r.italic ? 'italic' : undefined }}>
          {r.text}
        </Text>
      ))}
    </Text>
  );
}

export function LearnPage({ title, right, children, testID, scroll, home = '/learn' }: { title: string; home?: string; right?: ReactNode; children: ReactNode; testID: string; scroll?: RefObject<ComponentRef<typeof ScrollView> | null> }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  // nothing keeps sounding on the page after this one
  useFocusEffect(useCallback(() => stopPhrase, []));
  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID={testID}>
      <Row style={{ paddingHorizontal: space.xs, minHeight: 56 }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(home as never))} testID="learn-back" />
        <Text style={[{ color: t.text, flex: 1 }, displayText(t, 24)]} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {right}
      </Row>
      <ScrollView ref={scroll} contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl * 2 + insets.bottom, maxWidth: 720, width: '100%', alignSelf: 'center', gap: space.md }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}

/** An answer to choose. After answering: the right one and yours stand out. */
export function Option({ label, sub, state, onPress, children, testID }: { label: string; sub?: string; state: 'open' | 'right' | 'wrong' | 'other'; onPress: () => void; children?: ReactNode; testID?: string }) {
  const t = useTheme();
  const edge = state === 'right' ? t.ok : state === 'wrong' ? t.danger : 'transparent';
  return (
    <Pressable
      onPress={onPress}
      disabled={state !== 'open'}
      accessibilityRole="button"
      accessibilityLabel={`${label}${sub ? `, ${sub}` : ''}${state === 'right' ? ', the right answer' : state === 'wrong' ? ', your answer' : ''}`}
      testID={testID}
      style={({ pressed }) => [styles.option, { backgroundColor: pressed ? t.border : t.surface2, borderColor: edge, opacity: state === 'other' ? 0.5 : 1 }]}
    >
      <View style={{ flexShrink: 1 }}>
        {children ?? <Text style={{ color: t.text, fontSize: 17, fontWeight: '600' }}>{label}</Text>}
        {!!sub && <Text style={{ color: t.textDim, fontSize: font.small }}>{sub}</Text>}
      </View>
      {(state === 'right' || state === 'wrong') && <Icon name={state === 'right' ? 'checkmark-circle' : 'close-circle'} size={22} color={edge} />}
    </Pressable>
  );
}

/** Ten dots, filled as you go. */
export function Dots({ total, res }: { total: number; res: boolean[] }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6 }} accessible accessibilityRole="image" accessibilityLabel={`${res.filter(Boolean).length} of ${res.length} right so far, ${total} in all`}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: res[i] === undefined ? t.surface2 : res[i] ? t.ok : t.danger }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, minHeight: 54, borderRadius: 16, borderWidth: 2, paddingHorizontal: space.lg, paddingVertical: 10 },
});
