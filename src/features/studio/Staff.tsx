/** Notes on a staff, in the page's colours. */
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { staffSvg, type StaffOptions } from '../../core/studio/staff';
import { useTheme } from '../../ui/theme';

export function Staff({ opts, hit = null, height = 96, maxWidth, testID }: { opts: StaffOptions; hit?: number | null; height?: number; maxWidth?: number; testID?: string }) {
  const t = useTheme();
  const s = useMemo(() => staffSvg(opts, { ink: t.text, line: t.textDim, hit: t.accent }, hit), [opts, hit, t.text, t.textDim, t.accent]);
  let h = height;
  let w = (h * s.width) / s.height;
  // a little too wide shrinks to fit; a long line scrolls instead of becoming too small to read
  if (maxWidth && w > maxWidth && maxWidth / w > 0.7) {
    h *= maxWidth / w;
    w = maxWidth;
  }
  const art = (
    <View accessible accessibilityRole="image" accessibilityLabel={s.title} testID={testID} style={{ width: w, height: h }}>
      <SvgXml xml={s.xml} width={w} height={h} />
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
