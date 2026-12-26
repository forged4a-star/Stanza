/**
 * All of the app's movement comes from here: how a press sinks, how a page
 * arrives, how a marker slides, how a bar fills. With "reduce motion" on,
 * everything is simply in place.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable as Plain, StyleSheet, useWindowDimensions, View, type PressableProps, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { RISE_MS, riseDelay, sunkScale } from './motionMath';

export const NATIVE = Platform.OS !== 'web';
export const easeOut = Easing.bezier(0.22, 1, 0.36, 1);

let reduced = false;
if (Platform.OS === 'web') {
  const q = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined;
  reduced = !!q?.matches;
  q?.addEventListener?.('change', (e) => (reduced = e.matches));
} else {
  void AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduced = v), () => {});
  AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => (reduced = v));
}
/** Has the person asked their device for less movement? */
export const still = () => reduced;

/** A light tick under the finger when a choice changes. */
export const tick = () => {
  if (NATIVE) void Haptics.selectionAsync().catch(() => {});
};

export function useValue(start: number): Animated.Value {
  const [v] = useState(() => new Animated.Value(start));
  return v;
}

/** Move a value there: eased, or at once with reduced motion. */
export function glide(v: Animated.Value, to: number, ms = 320, native = NATIVE, delay = 0) {
  if (still()) return v.setValue(to);
  Animated.timing(v, { toValue: to, duration: ms, delay, easing: easeOut, useNativeDriver: native }).start();
}

const Sinking = Animated.createAnimatedComponent(Plain);

/**
 * A press that is felt: it sinks a few pixels and springs back. Takes everything React Native's own does.
 * `fixed` is for things that should not move, like the dim behind a sheet.
 */
export function Pressable({ style, onPressIn, onPressOut, onLayout, fixed, ref, ...rest }: PressableProps & { fixed?: boolean; ref?: Ref<ViewInstance> }) {
  const [down, setDown] = useState(false);
  const scale = useValue(1);
  const width = useRef(0);
  const live = !fixed && !!(rest.onPress || rest.onLongPress);
  if (!live) return <Plain ref={ref} style={style} onPressIn={onPressIn} onPressOut={onPressOut} onLayout={onLayout} {...rest} />;
  const own = StyleSheet.flatten(typeof style === 'function' ? style({ pressed: down }) : style) as ViewStyle | undefined;
  const at = Array.isArray(own?.transform) ? own.transform : [];
  return (
    <Sinking
      ref={ref}
      {...rest}
      onLayout={(e) => {
        width.current = e.nativeEvent.layout.width;
        onLayout?.(e);
      }}
      onPressIn={(e) => {
        if (typeof style === 'function') setDown(true);
        if (!still()) Animated.spring(scale, { toValue: sunkScale(width.current), useNativeDriver: NATIVE, speed: 60, bounciness: 0 }).start();
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (typeof style === 'function') setDown(false);
        Animated.spring(scale, { toValue: 1, useNativeDriver: NATIVE, speed: 22, bounciness: 7 }).start();
        onPressOut?.(e);
      }}
      style={[own, { transform: [...at, { scale }] } as object]}
    />
  );
}

/** Its children rise into place when they first appear. `i` is their place in the order. */
export function Rise({ i = 0, from = 14, slow, style, children, testID }: { i?: number; from?: number; /** for a long way up */ slow?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode; testID?: string }) {
  const v = useValue(still() ? 1 : 0);
  useEffect(() => glide(v, 1, slow ? RISE_MS * 2 : RISE_MS, NATIVE, riseDelay(i)), [v, i, slow]);
  return (
    <Animated.View testID={testID} style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** How far a page is scrolled, for the parts that appear as they come into view. */
export const ScrollY = createContext<Animated.Value | null>(null);

/** A part of a long page that settles into place as it is scrolled into view. Must sit directly in the scroll view. */
export function Reveal({ children, style, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const y = useContext(ScrollY);
  const { height } = useWindowDimensions();
  const [top, setTop] = useState<number | null>(null);
  const place = (e: { nativeEvent: { layout: { y: number } } }) => setTop(Math.round(e.nativeEvent.layout.y));
  if (!y || still())
    return (
      <View style={style} testID={testID}>
        {children}
      </View>
    );
  // finished by the time 60 px of it show, so the last part of a page always gets there
  const v = y.interpolate({ inputRange: [(top ?? 0) - height - 20, (top ?? 0) - height + 60], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <Animated.View onLayout={place} testID={testID} style={[style, { opacity: top === null ? 0 : v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** A thin bar that fills to its value (0 to 1). */
export function Fill({ value, color, track, height = 3, style }: { value: number; color: string; track: string; height?: number; style?: StyleProp<ViewStyle> }) {
  const v = useValue(still() ? value : 0);
  useEffect(() => glide(v, Math.max(0, Math.min(1, value)), 700, false, 120), [v, value]);
  return (
    <View style={[{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }, style]}>
      <Animated.View style={{ height, borderRadius: height, backgroundColor: color, width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

/** The marker behind the chosen one of several: it slides there, and starts out in place. */
export function Marker({ at, style }: { at: { x: number; w: number } | undefined; style: StyleProp<ViewStyle> }) {
  const x = useValue(0);
  const w = useValue(0);
  const placed = useRef(false);
  useEffect(() => {
    if (!at) return;
    if (!placed.current || still()) {
      x.setValue(at.x);
      w.setValue(at.w);
      placed.current = true;
      return;
    }
    const to = { useNativeDriver: false, speed: 18, bounciness: 4 };
    Animated.parallel([Animated.spring(x, { toValue: at.x, ...to }), Animated.spring(w, { toValue: at.w, ...to, bounciness: 0 })]).start();
  }, [at?.x, at?.w, x, w]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', opacity: at ? 1 : 0, left: x, width: w }, style]} />;
}
