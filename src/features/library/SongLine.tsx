/** A song in a list: its name in large type and a line of it. */
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import type { SongListItem } from '../../db/repo';
import { Icon, Row } from '../../ui/kit';
import { Pressable } from '../../ui/motion';
import { displayText, font, space, useTheme } from '../../ui/theme';

export function SongLine({ s, right, below, empty = 'No words yet', onPress, onLongPress, testID, hint }: { s: SongListItem; right?: string; below?: ReactNode; empty?: string; onPress: () => void; onLongPress?: () => void; testID?: string; hint?: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole="button" accessibilityLabel={s.title || 'Untitled'} accessibilityHint={hint} testID={testID} style={({ pressed }) => [{ paddingVertical: space.md }, pressed && { opacity: 0.75 }]}>
      <Row>
        {s.pinned && <Icon name="pin" size={15} color={t.accent} />}
        <Text style={[{ color: t.text, flex: 1 }, displayText(t, 23)]} numberOfLines={1}>
          {s.title || 'Untitled'}
        </Text>
        {!!right && <Text style={{ color: t.textDim, fontSize: font.small }}>{right}</Text>}
      </Row>
      <Text style={[{ color: t.textDim, fontSize: font.body, marginTop: 2 }, t.fonts.lyric ? { fontFamily: t.fonts.lyric } : null]} numberOfLines={s.match ? 2 : 1}>
        {s.match ?? (s.preview || empty)}
      </Text>
      {below}
    </Pressable>
  );
}
