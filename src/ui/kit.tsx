/** Shared UI pieces: buttons, chips, cards, rows, toggles, segmented control, slider. All follow the theme. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Animated, PanResponder, Platform, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { easeOut, Marker, NATIVE, Pressable, still, tick, useValue } from './motion';
import { alpha } from './color';
import { displayText, font, space, TAP, useTheme, type Theme } from './theme';

export type IconName = keyof typeof Ionicons.glyphMap;

/** Style props that React Native supports but its older type definitions do not list. */
const fx = (o: { backgroundImage?: string; boxShadow?: string }) => o as ViewStyle;

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
  const t = useTheme();
  return <Ionicons name={name} size={size} color={color ?? t.text} />;
}

/** Style for a screen's outermost view. See-through: the world's background is drawn once, behind every screen (ui/Backdrop.tsx). */
export function pageStyle(_t: Theme): ViewStyle {
  return { flex: 1, backgroundColor: 'transparent' };
}

/** A panel on the background. */
export function cardStyle(t: Theme, opts: { accentEdge?: string; padded?: boolean } = {}): ViewStyle {
  return {
    borderRadius: t.r.lg,
    overflow: 'hidden',
    backgroundColor: alpha(t.surface, 0.86),
    ...(opts.padded ? { padding: t.sp(space.md) } : null),
    // a colour of its own shows as a soft light from one corner
    ...(opts.accentEdge ? fx({ backgroundImage: `linear-gradient(115deg, ${alpha(opts.accentEdge, 0.2)} 0%, ${alpha(opts.accentEdge, 0)} 60%)` }) : null),
  };
}

export function Card({ children, style, accentEdge, padded = true, onPress, testID, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; accentEdge?: string; padded?: boolean; onPress?: () => void; testID?: string; accessibilityLabel?: string }) {
  const t = useTheme();
  const s = [cardStyle(t, { accentEdge, padded }), style];
  if (!onPress) return <View style={s} testID={testID}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} testID={testID} style={({ pressed }) => [s, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  color,
  size = 22,
  active,
  style,
  onLongPress,
  disabled,
  testID,
}: {
  icon: IconName;
  onPress?: () => void;
  onLongPress?: () => void;
  label: string;
  color?: string;
  size?: number;
  active?: boolean;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  testID?: string;
}) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active, disabled: !!disabled }}
      hitSlop={4}
      style={({ pressed }) => [
        styles.iconBtn,
        { borderRadius: t.r.pill },
        active && { backgroundColor: alpha(t.accent, 0.16) },
        pressed && { opacity: 0.6 },
        disabled && { opacity: 0.35 },
        style,
      ]}
    >
      <Ionicons name={icon} size={size} color={color ?? (active ? t.accent : t.text)} />
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  icon,
  kind = 'plain',
  disabled,
  busy,
  style,
  testID,
  compact,
}: {
  title: string;
  onPress?: () => void;
  icon?: IconName;
  kind?: 'primary' | 'plain' | 'danger' | 'ghost';
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  compact?: boolean;
}) {
  const t = useTheme();
  const primary = kind === 'primary';
  const fg = primary ? t.accentText : kind === 'danger' ? t.danger : t.text;
  const bg = primary ? t.accent : kind === 'ghost' ? 'transparent' : kind === 'danger' ? alpha(t.danger, 0.13) : alpha(t.surface2, 0.9);
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [
        styles.btn,
        { borderRadius: t.r.pill, minHeight: compact ? t.sp(40) : t.sp(TAP + 2), paddingHorizontal: t.sp(compact ? space.md : space.lg), minWidth: t.sp(compact ? 44 : TAP + 2), backgroundColor: bg },
        primary && fx({ backgroundImage: t.gradient, boxShadow: disabled ? undefined : t.shadow.glow }),
        pressed && { opacity: 0.88 },
        (disabled || busy) && { opacity: 0.45 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} size="small" /> : icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <Text style={[styles.btnText, { color: fg }, compact && { fontSize: font.small + 1 }]} numberOfLines={1}>
        {title}
      </Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, color, onLongPress, testID }: { label: string; selected?: boolean; onPress?: () => void; color?: string; onLongPress?: () => void; testID?: string }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress && (() => (selected !== undefined && tick(), onPress()))}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      aria-selected={!!selected}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.chip,
        { minHeight: t.sp(38), borderColor: selected ? alpha(t.accent, 0.55) : 'transparent', backgroundColor: selected ? (color ?? alpha(t.accent, 0.2)) : alpha(t.surface2, 0.8) },
        { borderRadius: t.r.pill },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Text style={{ color: selected ? t.text : t.textDim, fontSize: font.small + 1, fontWeight: selected ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: t.sp(space.sm) }, style]}>{children}</View>;
}

export function ListItem({
  title,
  subtitle,
  icon,
  onPress,
  right,
  onLongPress,
  danger,
  testID,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  onPress?: () => void;
  onLongPress?: () => void;
  right?: ReactNode;
  danger?: boolean;
  testID?: string;
}) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={title}
      style={({ pressed }) => [styles.item, { minHeight: t.sp(64) }, pressed && onPress && { backgroundColor: alpha(t.text, 0.05) }]}
    >
      {icon && <Ionicons name={icon} size={22} color={danger ? t.danger : t.accent} style={styles.itemIcon} />}
      <View style={{ flex: 1 }}>
        <Text style={{ color: danger ? t.danger : t.text, fontSize: font.body, fontWeight: '600' }} numberOfLines={2}>
          {title}
        </Text>
        {!!subtitle && (
          <Text style={{ color: t.textDim, fontSize: font.small, marginTop: 2 }} numberOfLines={2}>
            {subtitle}
          </Text>
        )}
      </View>
      {right}
    </Pressable>
  );
}

/** Rows that belong together, on one panel. */
export function Group({ title, children, pad, style }: { title?: string; children: ReactNode; /** for fields and text rather than rows */ pad?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View style={[{ marginTop: space.xl }, style]}>
      {!!title && (
        <Text style={[{ color: t.text, marginBottom: space.md }, displayText(t, 21)]} accessibilityRole="header">
          {title}
        </Text>
      )}
      <View style={[cardStyle(t), pad ? { padding: space.lg, gap: space.md } : { paddingVertical: space.xs }]}>{children}</View>
    </View>
  );
}

/** The on/off switch: the knob slides across and the pill fills with the accent. */
export function Toggle({ value }: { value: boolean }) {
  const t = useTheme();
  const v = useValue(value ? 1 : 0);
  useEffect(() => {
    if (still()) v.setValue(value ? 1 : 0);
    else Animated.timing(v, { toValue: value ? 1 : 0, duration: 220, easing: easeOut, useNativeDriver: NATIVE }).start();
  }, [v, value]);
  return (
    <View style={[styles.toggle, { backgroundColor: t.surface2, borderColor: value ? t.accent : t.border }]} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 16, backgroundColor: t.accent, opacity: v }]} />
      <Animated.View style={[styles.toggleKnob, { backgroundColor: value ? t.accentText : t.textDim, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }]} />
    </View>
  );
}

export function ToggleRow({ label, value, onChange, hint, testID, flush, icon }: { label: string; icon?: IconName; value: boolean; onChange: (v: boolean) => void; hint?: string; testID?: string; /** already inside padding */ flush?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => (tick(), onChange(!value))} style={[styles.item, { minHeight: t.sp(64) }, flush && { paddingHorizontal: 0 }]} accessibilityRole="switch" accessibilityState={{ checked: value }} aria-checked={value} accessibilityLabel={label} testID={testID}>
      {icon && <Ionicons name={icon} size={22} color={t.accent} style={styles.itemIcon} />}
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontSize: font.body, fontWeight: '600' }}>{label}</Text>
        {!!hint && <Text style={{ color: t.textDim, fontSize: font.small, marginTop: 2 }}>{hint}</Text>}
      </View>
      <Toggle value={value} />
    </Pressable>
  );
}

/** An on/off choice small enough to sit beside others. */
export function SwitchChip({ label, icon, value, onChange, testID }: { label: string; icon?: IconName; value: boolean; onChange: (v: boolean) => void; testID?: string }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => (tick(), onChange(!value))}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      aria-checked={value}
      accessibilityLabel={label}
      testID={testID}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: t.sp(40), paddingHorizontal: 10, borderRadius: t.r.pill, backgroundColor: value ? alpha(t.accent, 0.22) : 'transparent' }}
    >
      {icon && <Ionicons name={icon} size={17} color={value ? t.accent : t.textDim} />}
      <Text style={{ color: value ? t.text : t.textDim, fontSize: font.small + 1, fontWeight: value ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );
}

/** Pick one of a few: a soft track, and a marker that slides to your choice. */
export function Segmented<T extends string>({ options, value, onChange, testID }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; testID?: string }) {
  const t = useTheme();
  // five or more options do not fit side by side on a phone without cutting the words: let the row scroll sideways instead
  const scrolls = options.length >= 5;
  const scroller = useRef<ScrollViewInstance>(null);
  const [spots, setSpots] = useState<Record<string, { x: number; w: number }>>({});
  const [width, setWidth] = useState(0);
  const at = spots[value];
  useEffect(() => {
    if (scrolls && at && width) scroller.current?.scrollTo({ x: Math.max(0, at.x + at.w / 2 - width / 2), animated: !still() });
  }, [scrolls, at, width]);
  const items = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable
        key={o.value}
        onPress={() => (tick(), onChange(o.value))}
        onLayout={(e) => {
          const { x, width: w } = e.nativeEvent.layout;
          setSpots((m) => (m[o.value]?.x === x && m[o.value]?.w === w ? m : { ...m, [o.value]: { x, w } }));
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        aria-selected={on}
        accessibilityLabel={o.label}
        style={[styles.segItem, scrolls && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: space.lg }, { minHeight: t.sp(40) }]}
      >
        <Text style={{ color: on ? t.text : t.textDim, fontSize: font.small + 1, fontWeight: on ? '700' : '500' }} numberOfLines={1}>
          {o.label}
        </Text>
      </Pressable>
    );
  });
  const inner = (
    <>
      <Marker at={at} style={{ top: 4, bottom: 4, borderRadius: t.r.pill, backgroundColor: alpha(t.accent, 0.22) }} />
      {items}
    </>
  );
  return (
    <View testID={testID} style={[styles.track, { backgroundColor: alpha(t.surface2, 0.8), borderRadius: t.r.pill, borderColor: alpha(t.text, 0.1) }]} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {scrolls ? (
        <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.seg} keyboardShouldPersistTaps="handled">
          {inner}
        </ScrollView>
      ) : (
        <View style={styles.seg}>{inner}</View>
      )}
    </View>
  );
}

export function Field(props: TextInputProps & { label?: string }) {
  const t = useTheme();
  const { label, style, onFocus, onBlur, ...rest } = props;
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label && <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '600' }}>{label}</Text>}
      <TextInput
        placeholderTextColor={t.textFaint}
        {...rest}
        onFocus={(e) => (setFocused(true), onFocus?.(e))}
        onBlur={(e) => (setFocused(false), onBlur?.(e))}
        style={[styles.field, { minHeight: t.sp(TAP), borderRadius: t.r.md, color: t.text, backgroundColor: alpha(t.surface2, 0.9), borderColor: focused ? t.accent : alpha(t.text, 0.12) }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object), style]}
      />
    </View>
  );
}

/** A simple slider (0..1) with large touch area. */
/** clamp to 0..1, and snap to the ends within 2% so the minimum and maximum are easy to hit with a finger */
const snapEnds = (v: number) => (v >= 0.98 ? 1 : v <= 0.02 ? 0 : Math.max(0, Math.min(1, v)));

export function Slider({ value, onChange, label, testID, rainbow }: { value: number; onChange: (v: number) => void; label: string; testID?: string; rainbow?: boolean }) {
  const t = useTheme();
  const [w, setW] = useState(1);
  const wRef = useRef(1);
  wRef.current = w;
  const startX = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // keep the drag: a sheet or scroll view around the slider must not take it over halfway
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        startX.current = e.nativeEvent.locationX;
        onChangeRef.current(snapEnds(startX.current / wRef.current));
      },
      onPanResponderMove: (_, g) => onChangeRef.current(snapEnds((startX.current + g.dx) / wRef.current)),
    })
  ).current;
  const v = Math.max(0, Math.min(1, value));
  return (
    <View
      testID={testID}
      accessible
      role="slider"
      accessibilityLabel={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(Math.max(0, Math.min(1, v + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1))))}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ height: TAP, justifyContent: 'center' }}
      {...pan.panHandlers}
    >
      <View pointerEvents="none" style={[{ height: 6, borderRadius: 3, backgroundColor: t.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: t.border }, rainbow ? fx({ backgroundImage: 'linear-gradient(90deg, #ff4d4d, #ffb84d, #f0e84a, #4dd97a, #4dc3ff, #6b6bff, #c24dff, #ff4da6, #ff4d4d)' }) : null]}>
        {!rainbow && <View style={[{ height: 6, marginTop: -StyleSheet.hairlineWidth, marginLeft: -StyleSheet.hairlineWidth, borderRadius: 3, width: `${v * 100}%`, backgroundColor: t.accent }, fx({ backgroundImage: t.gradient })]} />}
      </View>
      <View pointerEvents="none" style={[styles.knob, { left: v * w - 13, backgroundColor: t.surface, borderColor: t.accent }, fx({ boxShadow: t.shadow.glow })]} />
    </View>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ marginTop: space.xl, marginBottom: space.sm }}>
      <Text style={[{ color: t.text }, displayText(t, 20)]} accessibilityRole="header">
        {children}
      </Text>
    </View>
  );
}

export function Empty({ icon, title, hint }: { icon: IconName; title: string; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: space.xxl, gap: space.sm }}>
      <Ionicons name={icon} size={34} color={t.accent} />
      <Text style={[{ color: t.text, textAlign: 'center' }, displayText(t, 24)]}>{title}</Text>
      {!!hint && <Text style={{ color: t.textDim, fontSize: font.small + 1, lineHeight: 20, textAlign: 'center', maxWidth: 300 }}>{hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  iconBtn: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  btn: { paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  btnText: { fontSize: font.body, fontWeight: '700' },
  chip: { paddingHorizontal: space.md, borderRadius: 999, borderWidth: 1, justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm },
  itemIcon: { width: 26, textAlign: 'center' },
  toggle: { width: 50, height: 30, padding: 3, borderWidth: 1, borderRadius: 16, justifyContent: 'center', overflow: 'hidden' },
  toggleKnob: { width: 22, height: 22, borderRadius: 11 },
  track: { overflow: 'hidden', borderWidth: 1 },
  seg: { flexDirection: 'row', paddingHorizontal: 4, paddingVertical: 4 },
  segItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  field: { paddingHorizontal: space.md, fontSize: font.body, borderWidth: 1 },
  knob: { position: 'absolute', width: 26, height: 26, borderRadius: 13, borderWidth: 3, top: (TAP - 26) / 2 },
});
