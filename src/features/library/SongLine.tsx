/** A song in a list: its name in large type, a line of it, and a thin line in its own colour that fills as it gets finished. */
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { songProgress } from '../../core/song/progress';
import type { SongListItem } from '../../db/repo';
import { alpha } from '../../ui/color';
import { Icon, Row } from '../../ui/kit';
import { Fill, Pressable } from '../../ui/motion';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { songColor } from './songColor';

export function SongLine({ s, right, below, empty = 'No words yet', onPress, onLongPress, testID, hint }: { s: SongListItem; right?: string; below?: ReactNode; empty?: string; onPress: () => void; onLongPress?: () => void; testID?: string; hint?: string }) {
  const t = useTheme();
  const p = songProgress({ title: s.title, ...s.progress });
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole="button" accessibilityLabel={s.title || 'Untitled'} accessibilityHint={hint} testID={testID} style={({ pressed }) => [{ paddingTop: space.md }, pressed && { opacity: 0.75 }]}>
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
      <View accessible accessibilityLabel={`${p.done} of ${p.total} parts done`} style={{ marginTop: space.md }}>
        <Fill value={p.fraction} color={songColor(s.id)} track={alpha(t.text, 0.12)} />
      </View>
    </Pressable>
  );
}
