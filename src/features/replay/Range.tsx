/** Two ends to drag over the replay, to say which stretch is meant. Pasted moments are marked on it. */
import { useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { TAP, useTheme } from '../../ui/theme';
import { alpha } from '../../ui/color';

const KNOB = 28;

export function Range({ from, to, marks, onChange, name }: { /** 0 to 1 */ from: number; to: number; marks: { at: number; made: boolean }[]; onChange: (from: number, to: number, /** the end that moved */ at: number) => void; /** what a screen reader says for each end */ name: (v: number) => string }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const now = useRef({ from, to, w, onChange });
  now.current = { from, to, w, onChange };
  const drag = useRef({ end: 'to' as 'from' | 'to', start: 0 });
  const move = (end: 'from' | 'to', x: number) => {
    const c = now.current;
    const v = Math.max(0, Math.min(1, x));
    if (end === 'from') c.onChange(Math.min(v, c.to), c.to, Math.min(v, c.to));
    else c.onChange(c.from, Math.max(v, c.from), Math.max(v, c.from));
  };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const c = now.current;
        const x = e.nativeEvent.locationX / Math.max(1, c.w);
        // the nearer end comes along; when they sit together, the side you touch decides
        const a = Math.abs(x - c.from);
        const b = Math.abs(x - c.to);
        drag.current = { end: a === b ? (x < c.from ? 'from' : 'to') : a < b ? 'from' : 'to', start: x };
        move(drag.current.end, x);
      },
      onPanResponderMove: (_, g) => move(drag.current.end, drag.current.start + g.dx / Math.max(1, now.current.w)),
    })
  ).current;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: TAP + 8, justifyContent: 'center' }} {...pan.panHandlers} testID="replay-range">
      <View pointerEvents="none" style={{ height: 30, borderRadius: 8, backgroundColor: t.surface2, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: from * w, width: Math.max(2, (to - from) * w), backgroundColor: alpha(t.accent, 0.28) }} />
        {marks.map((m, i) => (
          <View key={i} style={{ position: 'absolute', top: 6, bottom: 6, left: Math.max(2, Math.min(w - 6, m.at * w - 2)), width: 4, borderRadius: 2, backgroundColor: m.made ? t.textDim : t.accent }} />
        ))}
      </View>
      {(['from', 'to'] as const).map((end) => {
        const v = end === 'from' ? from : to;
        return (
          <View
            key={end}
            pointerEvents="none"
            accessible
            role="slider"
            accessibilityLabel={end === 'from' ? 'Start of the part' : 'End of the part'}
            accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100), text: name(v) }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => move(end, v + (e.nativeEvent.actionName === 'increment' ? 0.05 : -0.05))}
            style={[styles.end, { left: end === 'from' ? v * w - 4 : v * w - 8, backgroundColor: t.accent }]}
            testID={`replay-${end}`}
          >
            <View style={{ width: 2, height: 14, borderRadius: 1, backgroundColor: t.accentText }} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  end: { position: 'absolute', width: 12, height: KNOB + 12, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
});
