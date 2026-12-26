/** The slow life of a wallpaper: stars wander, waves sway, rain falls. It holds still when asked. */
import { useEffect, useMemo } from 'react';
import { Animated, Easing } from 'react-native';
import type { SceneId } from '../core/worlds/background';
import { NATIVE, still, useValue } from './motion';

export interface Depth {
  /** transforms for what is far and what is near */
  far: object;
  near: object;
  farFade?: Animated.AnimatedInterpolation<number>;
  nearFade?: Animated.AnimatedInterpolation<number>;
}

const slow = Easing.inOut(Easing.sin);

/** Back and forth between -1 and 1, from wherever it was. */
function sway(v: Animated.Value, ms: number): () => void {
  let on = true;
  let to = 1;
  const go = () => {
    Animated.timing(v, { toValue: to, duration: ms, easing: slow, useNativeDriver: NATIVE }).start(({ finished }) => {
      to = -to;
      if (finished && on) go();
    });
  };
  go();
  return () => {
    on = false;
    v.stopAnimation();
  };
}

/** 0 to 1 and again; at rest it stands in the middle. */
function fall(v: Animated.Value, ms: number): () => void {
  let on = true;
  const go = (left: number) => {
    Animated.timing(v, { toValue: 1, duration: ms * left, easing: Easing.linear, useNativeDriver: NATIVE }).start(({ finished }) => {
      if (!finished || !on) return;
      v.setValue(0);
      go(1);
    });
  };
  go(0.5);
  return () => {
    on = false;
    v.stopAnimation();
    Animated.timing(v, { toValue: 0.5, duration: 900, easing: slow, useNativeDriver: NATIVE }).start();
  };
}

export function useDrift(scene: SceneId, alive: boolean): Depth {
  const a = useValue(0);
  const b = useValue(0);
  const p = useValue(0.5);
  const q = useValue(0.5);
  const rain = scene === 'rain';
  useEffect(() => {
    if (!alive || scene === 'none' || still()) return;
    const stop = rain ? [fall(p, 15000), fall(q, 10000)] : [sway(a, 15000), sway(b, 11000)];
    return () => stop.forEach((f) => f());
  }, [alive, scene, rain, a, b, p, q]);
  return useMemo(() => {
    const by = (v: Animated.Value, n: number) => v.interpolate({ inputRange: [-1, 1], outputRange: [-n, n] });
    if (rain) {
      const down = (v: Animated.Value, n: number) => [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [n * 0.3, -n * 0.3] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-n, n] }) }];
      const fade = (v: Animated.Value) => v.interpolate({ inputRange: [0, 0.25, 0.75, 1], outputRange: [0, 1, 1, 0] });
      return { far: down(p, 30), near: down(q, 60), farFade: fade(p), nearFade: fade(q) };
    }
    const grow = scene === 'sun' ? [{ scale: b.interpolate({ inputRange: [-1, 0, 1], outputRange: [1.05, 1, 1.05] }) }] : [];
    return {
      far: [{ translateX: by(a, 6) }, { translateY: by(b, 4) }],
      near: [{ translateX: by(a, -16) }, { translateY: by(b, scene === 'waves' ? 12 : -8) }, ...grow],
      nearFade: scene === 'stars' ? b.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.45, 1, 0.6] }) : undefined,
    };
  }, [scene, rain, a, b, p, q]);
}
