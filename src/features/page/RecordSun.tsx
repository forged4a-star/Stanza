/**
 * The record button: a red disc. Recording, it draws in and 24 lines stand
 * around it, moving with the sound and slowly turning. With the keyboard open
 * it is small, at the bottom right.
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { follow, sunPath } from '../../core/page/sun';
import { glide, NATIVE, Pressable, still, useValue } from '../../ui/motion';
import { mic } from '../capture/capture';

export const SUN_RED = '#ef4136';
/** the whole button; the disc is 72 % of it */
export const SUN = 112;
const SMALL = 46 / SUN;
const TURN_MS = 36000;

function Rays({ thick }: { thick: number }) {
  const [d, setD] = useState(() => sunPath(0.6, 0));
  const turn = useValue(0);
  useEffect(() => {
    if (still()) return;
    const spin = Animated.loop(Animated.timing(turn, { toValue: 1, duration: TURN_MS, easing: Easing.linear, useNativeDriver: NATIVE }));
    spin.start();
    let frame = 0;
    let last = 0;
    let level = 0;
    const t0 = Date.now();
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const now = Date.now();
      if (now - last < 32) return;
      last = now;
      level = follow(level, mic.level);
      setD(sunPath(level, (now - t0) / 1000));
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      spin.stop();
    };
  }, [turn]);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
      <Svg width={SUN} height={SUN} viewBox="0 0 120 120">
        <Path d={d} stroke={SUN_RED} strokeWidth={thick} strokeLinecap="round" fill="none" />
      </Svg>
    </Animated.View>
  );
}

interface Props {
  recording: boolean;
  busy: boolean;
  /** the keyboard is open */
  small: boolean;
  /** width of the bar it sits in, and that bar's height */
  width: number;
  height: number;
  onPress: () => void;
  onLongPress: () => void;
}

export function RecordSun({ recording, busy, small, width, height, onPress, onLongPress }: Props) {
  const corner = useValue(small ? 1 : 0);
  const draw = useValue(recording ? 1 : 0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else glide(corner, small ? 1 : 0, 320);
  }, [corner, small]);
  useEffect(() => glide(draw, recording ? 1 : 0, 260), [draw, recording]);
  // from the middle to 41 px in from the right edge
  const across = Math.max(0, width / 2 - 41);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.at,
        { top: (height - SUN) / 2, left: width / 2 - SUN / 2 },
        { transform: [{ translateX: corner.interpolate({ inputRange: [0, 1], outputRange: [0, across] }) }, { scale: corner.interpolate({ inputRange: [0, 1], outputRange: [1, SMALL] }) }] },
      ]}
    >
      {recording && <Rays thick={small ? 4.2 : 3.6} />}
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        disabled={busy}
        // a mouse press would take the caret out of the words
        {...({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object)}
        style={styles.press}
        accessibilityRole="button"
        accessibilityLabel={recording ? 'Stop and save' : 'Record'}
        accessibilityHint={recording ? undefined : 'Records a take for the part you are on. Hold to record a loose idea.'}
        testID="record"
      >
        <Animated.View style={[styles.disc, { transform: [{ scale: draw.interpolate({ inputRange: [0, 1], outputRange: [1, 0.61] }) }] }]} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute', width: SUN, height: SUN },
  press: { width: SUN, height: SUN, alignItems: 'center', justifyContent: 'center' },
  disc: { width: SUN * 0.72, height: SUN * 0.72, borderRadius: SUN, backgroundColor: SUN_RED },
});
