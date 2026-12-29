/** Notes on a staff, in the page's colours. With `onPress`, each chord or note can be pressed to hear it. */
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { T } from '../../core/studio/theory';
import { staffSvg, type StaffOptions } from '../../core/studio/staff';
import { alpha } from '../../ui/color';
import { Pressable } from '../../ui/motion';

import { useTheme } from '../../ui/theme';

export function Staff({ opts, hit = null, height = 96, maxWidth, onPress, testID }: { opts: StaffOptions; hit?: number | null; height?: number; maxWidth?: number; onPress?: (i: number) => void; testID?: string }) {
  const t = useTheme();
  const s = useMemo(() => staffSvg(opts, { ink: t.text, line: t.textDim, hit: t.accent }, hit), [opts, hit, t.text, t.textDim, t.accent]);
  let h = height;
  let w = (h * s.width) / s.height;
  // a little too wide shrinks to fit; a long line scrolls instead of becoming too small to read
  if (maxWidth && w > maxWidth && maxWidth / w > 0.7) {
    h *= maxWidth / w;
    w = maxWidth;
  }
  const k = w / s.width;
  const picture = (
    <View accessible accessibilityRole="image" accessibilityLabel={s.title} testID={testID} style={{ width: w, height: h }}>
      <SvgXml xml={s.xml} width={w} height={h} />
    </View>
  );
  const art = !onPress ? (
    picture
  ) : (
    <View style={{ width: w, height: h }}>
      {picture}
      {s.spots.map(({ i, from, to }, n) => {
        const it = opts.items[i];
        // you can press anywhere up to the next one; only the part around the notes lights up
        const end = s.spots[n + 1]?.from ?? s.width;
        return (
          <Pressable key={i} onPress={() => onPress(i)} accessibilityRole="button" accessibilityLabel={`Play ${it.label ?? [it.n].flat().map((x) => (typeof x === 'string' ? T.name(T.parse(x)) : T.name(x!))).join(' ')}`} testID={`staff-note-${i}`} style={{ position: 'absolute', left: from * k, width: (end - from) * k, top: 0, bottom: 0 }}>
            {({ pressed }) => <View style={{ width: (to - from) * k, flex: 1, borderRadius: 14, backgroundColor: pressed || hit === i ? alpha(t.accent, 0.2) : 'transparent' }} />}
          </Pressable>
        );
      })}
    </View>
  );
  return maxWidth && w > maxWidth ? (
    <ScrollView horizontal style={{ maxWidth }} showsHorizontalScrollIndicator={false}>
      {art}
    </ScrollView>
  ) : (
    art
  );
}
