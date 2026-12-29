/** Draws a background edge to edge: colours, a scene, or a photo under a wash that keeps text readable. */
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import type { SceneId } from '../core/worlds/background';
import { useArtUri } from './useArtUri';
import { useDrift, type Depth } from './drift';
import { glide, still, useValue } from './motion';
import type { Theme } from './themeEngine';

const fill = StyleSheet.absoluteFill;

export type { Depth };

export function Backdrop({ t, testID, depth }: { t: Theme; testID?: string; depth?: Depth }) {
  const { scene, layers, photo, scrim } = t.page;
  const uri = useArtUri(photo);
  const [broken, setBroken] = useState<string | null>(null);
  const c = layers.join();
  return (
    <View pointerEvents="none" testID={testID} style={[fill, { overflow: 'hidden' }, wash(t)]}>
      {scene !== 'none' &&
        (depth ? (
          <>
            <Animated.View style={[styles.roomy, { transform: depth.far as [], opacity: depth.farFade ?? 1 }]}>
              <Scene id={scene} c={c} only="far" />
            </Animated.View>
            <Animated.View style={[styles.roomy, { transform: depth.near as [], opacity: depth.nearFade ?? 1 }]}>
              <Scene id={scene} c={c} only="near" />
            </Animated.View>
          </>
        ) : (
          <Scene id={scene} c={c} />
        ))}
      {photo && uri && broken !== uri && (
        <>
          <Animated.View style={depth ? [styles.roomy, { transform: depth.far as [] }] : fill}>
            <Image source={{ uri }} style={fill} resizeMode="cover" onError={() => setBroken(uri)} accessibilityIgnoresInvertColors />
          </Animated.View>
          <View style={[fill, { backgroundColor: scrim!.color, opacity: scrim!.opacity }]} />
        </>
      )}
    </View>
  );
}

/** the plain colours of a background, without its picture */
export function wash(t: Theme): ViewStyle {
  const { from, to } = t.page;
  return { backgroundColor: from, ...(from !== to ? ({ backgroundImage: `linear-gradient(170deg, ${from} 0%, ${to} 100%)` } as ViewStyle) : null) };
}

/**
 * The wallpaper behind every page. It cross-fades when you walk from one world
 * to another, and steps back (`veil`) on pages where you read or work.
 */
export function LiveBackdrop({ t, veil, ms = 420, alive = false, testID }: { t: Theme; veil: number; /** how long it takes to step back or near */ ms?: number; /** the picture moves, slowly */ alive?: boolean; testID?: string }) {
  const key = JSON.stringify(t.page);
  const [stack, setStack] = useState([{ key, t }]);
  const top = stack[stack.length - 1];
  if (top.key !== key) setStack([top, { key, t }]);
  const fade = useValue(1);
  const dim = useValue(veil);
  const first = useRef(true);
  // before the new picture is drawn, so it never flashes in at full strength
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!still()) fade.setValue(0);
    glide(fade, 1, 460);
    const done = setTimeout(() => setStack((s) => s.slice(-1)), 520);
    return () => clearTimeout(done);
  }, [key, fade]);
  useEffect(() => glide(dim, veil, ms), [dim, veil, ms]);
  return (
    <View pointerEvents="none" style={fill}>
      {stack.map((x, i) => (
        <Animated.View key={x.key} style={[fill, i > 0 && { opacity: fade }]}>
          <Living t={x.t} alive={alive && i === stack.length - 1} testID={i === stack.length - 1 ? testID : undefined} />
        </Animated.View>
      ))}
      <Animated.View testID="veil" style={[fill, wash(t), { opacity: dim }]} />
    </View>
  );
}

function Living({ t, alive, testID }: { t: Theme; alive: boolean; testID?: string }) {
  return <Backdrop t={t} depth={useDrift(t.page.scene, alive)} testID={testID} />;
}

const styles = StyleSheet.create({ roomy: { position: 'absolute', top: -36, bottom: -36, left: -24, right: -24 } });

const wave = (y: number, amp: number, len: number, shift: number) => {
  let d = `M${-len + shift} ${y}`;
  for (let x = -len + shift; x < 100 + len; x += len) d += `q${len / 4} ${-amp} ${len / 2} 0t${len / 2} 0`;
  return d;
};

/** the same stars every time */
const dots = (() => {
  let s = 42;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 90 }, () => ({ x: r() * 100, y: r() * 200, r: 0.15 + r() ** 3 * 0.75, k: Math.floor(r() * 3) }));
})();

/** One picture, or only its far or near half, so the two can move apart. */
const Scene = memo(function Scene({ id, c, only }: { id: SceneId; c: string; only?: 'far' | 'near' }) {
  const [a, b, d] = c.split(',');
  const far = only !== 'near';
  const near = only !== 'far';
  /** the i-th of many small things: every third is near */
  const has = (i: number) => (i % 3 === 2 ? near : far);
  return (
    <Svg style={fill} width="100%" height="100%" viewBox="0 0 100 200" preserveAspectRatio="xMidYMax slice">
      {id === 'hills' && (
        <>
          {far && <Path d="M-60 128Q-20 96 22 124T100 112T170 130V210H-60Z" fill={a} />}
          {near && <Path d="M-60 152Q0 124 44 148T112 138T170 156V210H-60Z" fill={b} />}
          {near && <Path d="M-60 180Q-10 154 38 174T170 172V210H-60Z" fill={d} />}
        </>
      )}
      {id === 'waves' && (
        <>
          {far && <Path d={`${wave(110, 11, 74, 0)}V210H-80Z`} fill={a} />}
          {near && <Path d={`${wave(140, 9, 58, -20)}V210H-80Z`} fill={b} />}
          {near && <Path d={`${wave(168, 8, 46, 8)}V210H-80Z`} fill={d} />}
        </>
      )}
      {id === 'stars' && dots.map((p, i) => has(p.k) && <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill={[a, b, d][p.k]} />)}
      {id === 'sun' && (
        <>
          {far && <Circle cx={74} cy={62} r={62} fill={a} />}
          {near && <Circle cx={74} cy={62} r={42} fill={b} />}
          {near && <Circle cx={74} cy={62} r={24} fill={d} />}
        </>
      )}
      {id === 'rain' &&
        Array.from({ length: 46 }, (_, i) => {
          if (!has(i)) return null;
          const x = (i * 37) % 120;
          const y = (i * 61) % 190;
          return <Line key={i} x1={x} y1={y} x2={x - 5} y2={y + 17} stroke={[a, b, d][i % 3]} strokeWidth={0.7} strokeLinecap="round" />;
        })}
      {id === 'vinyl' && far && (
        <G>
          <Circle cx={88} cy={156} r={74} fill={a} />
          {[68, 62, 56, 50, 44, 38].map((r) => (
            <Circle key={r} cx={88} cy={156} r={r} fill="none" stroke={b} strokeWidth={0.6} />
          ))}
          <Circle cx={88} cy={156} r={24} fill={d} />
        </G>
      )}
      {id === 'strings' && [0, 1, 2, 3, 4].map((i) => (i % 2 ? near : far) && <Path key={i} d={`M-60 ${96 + i * 9}C0 ${50 + i * 13} 40 ${170 + i * 4} 100 ${112 + i * 9}S180 ${80 + i * 9} 200 ${90 + i * 9}`} fill="none" stroke={[a, b, d, b, a][i]} strokeWidth={1.1} />)}
    </Svg>
  );
});
