/** Seven days as bars, today last. */
import { Text, View } from 'react-native';
import { useTheme } from '../../ui/theme';

export function WeekBars({ label, days, least }: { label: string; days: { key: string; label: string; value: number; say: string }[]; /** the smallest top of the scale, so one short day does not fill it */ least: number }) {
  const t = useTheme();
  const max = Math.max(least, ...days.map((d) => d.value));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 72 }} accessible accessibilityRole="image" accessibilityLabel={`${label}: ${days.map((d) => `${d.label} ${d.say}`).join(', ')}`}>
      {days.map((d, i) => (
        <View key={d.key} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
          <View style={{ width: '100%', height: Math.max(3, (d.value / max) * 50), borderRadius: 4, backgroundColor: d.value ? t.accent : t.border, opacity: i === days.length - 1 ? 1 : 0.7 }} />
          <Text style={{ color: t.textDim, fontSize: 12 }}>{d.label}</Text>
        </View>
      ))}
    </View>
  );
}
