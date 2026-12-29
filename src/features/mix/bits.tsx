/** The few shapes Mix and Practice are made of. */
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { FONT_FAMILIES, QUIET_ITALIC } from '../../ui/fontFamilies';
import { Pressable } from '../../ui/motion';
import { displayText, font, TAP, useTheme } from '../../ui/theme';

export function Big({ children, testID }: { children: ReactNode; testID?: string }) {
  const t = useTheme();
  return (
    <Text style={[{ color: t.text }, displayText(t, 32)]} accessibilityRole="header" testID={testID}>
      {children}
    </Text>
  );
}
export function Say({ children, bright, testID }: { children: ReactNode; bright?: boolean; testID?: string }) {
  const t = useTheme();
  return (
    <Text style={{ color: bright ? t.text : t.textDim, fontSize: 18, lineHeight: 27 }} testID={testID}>
      {children}
    </Text>
  );
}
/** a small name over something */
export function Name({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.textDim, fontFamily: QUIET_ITALIC, fontSize: 16, lineHeight: 22 }}>{children}</Text>;
}
/** words from a song */
export function Lyric({ children, testID }: { children: ReactNode; testID?: string }) {
  const t = useTheme();
  return (
    <Text style={{ color: t.text, fontFamily: FONT_FAMILIES.display.regular, fontSize: 22, lineHeight: 32 }} testID={testID}>
      {children}
    </Text>
  );
}
export function Way({ children, onPress, testID }: { children: ReactNode; onPress: () => void; testID?: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={{ minHeight: TAP + 4, justifyContent: 'center', alignSelf: 'flex-start' }} accessibilityRole="button" testID={testID}>
      <Text style={{ color: t.text, fontSize: font.body + 2, lineHeight: 24 }}>{children}</Text>
    </Pressable>
  );
}
