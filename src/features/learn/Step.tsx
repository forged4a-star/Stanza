import { Text, View } from 'react-native';
import { alpha } from '../../ui/color';
import { Icon } from '../../ui/kit';
import { Pressable } from '../../ui/motion';
import { displayText, font, space, useTheme } from '../../ui/theme';

/** A lesson on the line that runs down the page. The line fills in behind you. */
export function Step({ title, sub, state, last, onPress, testID }: { title: string; sub: string; state: 'done' | 'next' | 'later' | 'locked'; last: boolean; onPress: () => void; testID: string }) {
  const t = useTheme();
  const quiet = alpha(t.text, 0.18);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}${state === 'done' ? ', finished' : state === 'next' ? ', next' : state === 'locked' ? ', locked' : ''}`} testID={testID} style={({ pressed }) => [{ flexDirection: 'row', gap: space.lg }, pressed && { opacity: 0.75 }]}>
      <View style={{ width: 28, alignItems: 'center' }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, marginTop: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: state === 'done' ? t.accent : 'transparent', borderWidth: state === 'done' ? 0 : 2, borderColor: state === 'next' ? t.accent : quiet }}>
          {state === 'done' && <Icon name="checkmark" size={17} color={t.accentText} />}
          {state === 'locked' && <Icon name="lock-closed" size={13} color={t.textDim} />}
          {state === 'next' && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.accent }} />}
        </View>
        {!last && <View style={{ flex: 1, width: 2, marginVertical: 3, borderRadius: 1, backgroundColor: state === 'done' ? t.accent : quiet }} />}
      </View>
      <View style={{ flex: 1, paddingBottom: space.xl, opacity: state === 'locked' ? 0.6 : 1 }}>
        <Text style={[{ color: t.text }, displayText(t, 19)]}>{title}</Text>
        <Text style={{ color: t.textDim, fontSize: font.small + 1, lineHeight: 20 }}>{sub}</Text>
      </View>
    </Pressable>
  );
}
