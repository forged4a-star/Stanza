/** A song to go and listen to, and what to listen for. */
import { Linking, Text, View } from 'react-native';
import { IconButton } from '../../ui/kit';
import { Pressable } from '../../ui/motion';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { Rich } from './parts';

export function ListenRow({ who, song, what, source }: { who: string; song: string; what: string; source?: [string, string] }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }} testID="lesson-listen">
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[{ color: t.text }, displayText(t, 21)]}>{song}</Text>
        <Rich html={who} style={{ color: t.accent, fontSize: font.body, lineHeight: 22 }} />
        <Rich html={what} />
        {source && (
          <Pressable onPress={() => void Linking.openURL(source[1])} style={{ minHeight: 44, justifyContent: 'center' }} accessibilityRole="link" accessibilityLabel={`Read more: ${source[0]}`} testID="lesson-source">
            <Text style={{ color: t.textDim, fontSize: font.small + 1, textDecorationLine: 'underline' }}>{source[0]}</Text>
          </Pressable>
        )}
      </View>
      <IconButton
        icon="open-outline"
        label={`Find ${song} on YouTube`}
        onPress={() => void Linking.openURL(`https://www.youtube.com/results?search_query=${encodeURIComponent(`${who.replace('&amp;', '&')} ${song.replace(' (album)', '')}`)}`)}
      />
    </View>
  );
}
