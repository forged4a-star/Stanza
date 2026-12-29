/** The answer to "ask": what rhymes, in one row above the bar. It leaves by itself. */
import { useMemo } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { fewRhymes, type Asked } from '../../core/page/ask';
import { FONT_FAMILIES, QUIET_ITALIC } from '../../ui/fontFamilies';
import { Pressable } from '../../ui/motion';
import { space, useTheme } from '../../ui/theme';
import { echoStyle } from './LyricPage';

export const ASK_STRIP = 72;

export function AskStrip({ asked, echoes, fade, onMore }: { asked: Asked; echoes: boolean; fade: Animated.Value; onMore: () => void }) {
  const t = useTheme();
  const words = useMemo(() => fewRhymes(asked.word, 5), [asked.word]);
  return (
    <Animated.View style={{ opacity: fade }}>
      <Pressable fixed onPress={onMore} style={styles.strip} accessibilityRole="button" accessibilityLabel={`Rhymes for ${asked.word}: ${words.join(', ') || 'none close'}`} accessibilityHint="Shows every rhyme and what the word means" testID="ask-strip">
        <Text style={{ color: t.textDim, fontFamily: QUIET_ITALIC, fontSize: 15, lineHeight: 22 }} numberOfLines={1}>
          {words.length ? 'rhymes with ' : 'no close rhyme for '}
          <Text style={{ color: t.accent }}>{asked.word}</Text>
          {echoes && '\u00a0\u00a0\u00a0\u00a0 '}
          {echoes && <Text style={echoStyle(t)}>same vowel</Text>}
        </Text>
        <Text style={{ color: t.text, fontFamily: FONT_FAMILIES.display.regular, fontSize: 19, lineHeight: 30 }} numberOfLines={1}>
          {words.length ? words.join('\u00a0\u00a0\u00a0 ') : 'Look it up'}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  strip: { height: ASK_STRIP, justifyContent: 'center', paddingHorizontal: space.xl, maxWidth: 760, width: '100%', alignSelf: 'center' },
});
