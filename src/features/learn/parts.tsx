/** Pieces every Learn page is made of. */
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { liveInstrument, playPhrase, stopPhrase, wake, type LiveSound } from '../../audio/live';
import { hasBank, isSampled } from '../../core/audio/samples';
import { loadInstrument } from '../../audio/instruments';
import { rich } from '../../core/studio/content';
import type { Phrase } from '../../core/studio/phrase';
import { Icon } from '../../ui/kit';
import { Page } from '../../ui/Page';
import { font, space, useTheme } from '../../ui/theme';
import { Pressable } from '../../ui/motion';
import { usePiano } from '../piano/store';

let turn = 0;
export const hush = () => {
  turn++;
  stopPhrase();
};

/** Play it, light it on the piano if that is open, and say which staff note is sounding. */
export function hear(p: Phrase, onStep?: (i: number | null) => void, inst?: LiveSound) {
  const mine = ++turn;
  const as = inst ?? liveInstrument();
  if (isSampled(as) && !hasBank(as)) {
    // the first press after opening the app can come before the recording is ready
    wake();
    void loadInstrument(as).then(() => mine === turn && start(p, onStep, inst));
  } else start(p, onStep, inst);
}
function start(p: Phrase, onStep?: (i: number | null) => void, inst?: LiveSound) {
  playPhrase(p, {
    inst,
    onEvent: (e) => {
      // a drum or an echo sounds without being a step of its own
      if (e.drum || (e.i === undefined && e.m?.length)) return;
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
  // nothing keeps sounding on the page after this one
  useFocusEffect(useCallback(() => hush, []));
  return (
    <Page quiet title={title} home={home} backID="learn-back" right={right} testID={testID} scroll={scroll} width={720}>
      {children}
    </Page>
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
