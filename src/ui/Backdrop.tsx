/** Draws a background edge to edge: colours, a scene, or a photo under a wash that keeps text readable. */
import { memo, useState } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import type { SceneId } from '../core/worlds/background';
import { useArtUri } from './useArtUri';
import type { Theme } from './themeEngine';

const fill = StyleSheet.absoluteFill;

export function Backdrop({ t, testID }: { t: Theme; testID?: string }) {
  const { from, to, scene, layers, photo, scrim } = t.page;
  const uri = useArtUri(photo);
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <View pointerEvents="none" testID={testID} style={[fill, { backgroundColor: from, overflow: 'hidden' }, from !== to && ({ backgroundImage: `linear-gradient(170deg, ${from} 0%, ${to} 100%)` } as ViewStyle)]}>
      {scene !== 'none' && <Scene id={scene} c={layers.join()} />}
      {photo && uri && broken !== uri && (
        <>
          <Image source={{ uri }} style={fill} resizeMode="cover" onError={() => setBroken(uri)} accessibilityIgnoresInvertColors />
          <View style={[fill, { backgroundColor: scrim!.color, opacity: scrim!.opacity }]} />
        </>
      )}
    </View>
  );
}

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

const Scene = memo(function Scene({ id, c }: { id: SceneId; c: string }) {
  const [a, b, d] = c.split(',');
  return (
    <Svg style={fill} width="100%" height="100%" viewBox="0 0 100 200" preserveAspectRatio="xMidYMax slice">
      {id === 'hills' && (
        <>
          <Path d="M-60 128Q-20 96 22 124T100 112T170 130V210H-60Z" fill={a} />
          <Path d="M-60 152Q0 124 44 148T112 138T170 156V210H-60Z" fill={b} />
          <Path d="M-60 180Q-10 154 38 174T170 172V210H-60Z" fill={d} />
        </>
      )}
      {id === 'waves' && (
        <>
          <Path d={`${wave(110, 11, 74, 0)}V210H-80Z`} fill={a} />
          <Path d={`${wave(140, 9, 58, -20)}V210H-80Z`} fill={b} />
          <Path d={`${wave(168, 8, 46, 8)}V210H-80Z`} fill={d} />
        </>
      )}
      {id === 'stars' && dots.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill={[a, b, d][p.k]} />)}
      {id === 'sun' && (
        <>
          <Circle cx={74} cy={62} r={62} fill={a} />
          <Circle cx={74} cy={62} r={42} fill={b} />
          <Circle cx={74} cy={62} r={24} fill={d} />
        </>
      )}
      {id === 'rain' &&
        Array.from({ length: 46 }, (_, i) => {
          const x = (i * 37) % 120;
          const y = (i * 61) % 190;
          return <Line key={i} x1={x} y1={y} x2={x - 5} y2={y + 17} stroke={[a, b, d][i % 3]} strokeWidth={0.7} strokeLinecap="round" />;
        })}
      {id === 'vinyl' && (
        <G>
          <Circle cx={88} cy={156} r={74} fill={a} />
          {[68, 62, 56, 50, 44, 38].map((r) => (
            <Circle key={r} cx={88} cy={156} r={r} fill="none" stroke={b} strokeWidth={0.6} />
          ))}
          <Circle cx={88} cy={156} r={24} fill={d} />
        </G>
      )}
      {id === 'strings' && [0, 1, 2, 3, 4].map((i) => <Path key={i} d={`M-60 ${96 + i * 9}C0 ${50 + i * 13} 40 ${170 + i * 4} 100 ${112 + i * 9}S180 ${80 + i * 9} 200 ${90 + i * 9}`} fill="none" stroke={[a, b, d, b, a][i]} strokeWidth={1.1} />)}
    </Svg>
  );
});
