/** Playable piano keys: many fingers, sliding from key to key, scale colours and labels. */
import { memo, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { T } from '../../core/studio/theory';
import { useSettings } from '../../store/settings';
import { alpha, mix } from '../../ui/color';
import { useTheme, type Theme } from '../../ui/theme';
import { keyDown, keyUp, usePiano } from './store';
import { touchHandlers } from './touch';

const isWhite = (m: number) => ![1, 3, 6, 8, 10].includes(m % 12);
/** the computer keys that play, from the C on the left */
export const TYPING: Record<string, number> = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ';': 16 };

export interface Face {
  t?: string;
  tone?: 'root' | 'in' | 'off';
}

export function useFaces(): (m: number) => Face {
  const p = useSettings((s) => s.piano);
  const lo = usePiano((s) => s.lo);
  return useMemo(() => {
    const degs = T.scale(p.scale).degs;
    const names = new Map(T.notesOf(T.bestRoot(p.root, degs), degs).map((n, i) => [T.pc(n), [T.name(n), T.prettyDeg(degs[i])]]));
    const all = p.scale === 'chromatic';
    return (m) => {
      const pc = m % 12;
      const s = names.get(pc);
      const tone = all ? undefined : pc === p.root ? 'root' : s ? 'in' : 'off';
      if (p.labels === 'none') return { tone };
      if (p.labels === 'typing') return { tone, t: Object.keys(TYPING).find((k) => TYPING[k] + lo + 12 === m)?.toUpperCase() };
      if (p.labels === 'degrees') return { tone, t: s?.[1] };
      return { tone, t: all ? (pc === 0 ? T.name(T.fromMidi(m), 1) : isWhite(m) ? T.name(T.fromMidi(m)) : undefined) : s?.[0] };
    };
  }, [p.root, p.scale, p.labels, lo]);
}

const Key = memo(function Key({ m, x, w, h, face, down, on, picked, t }: { m: number; x: number; w: number; h: number; face: Face; /** under a finger */ down: boolean; /** lit from somewhere else */ on: boolean; picked: boolean; t: Theme }) {
  const white = isWhite(m);
  const base = white ? '#f7f5f0' : '#1c1b20';
  const tint = face.tone === 'root' ? mix(base, t.accent, white ? 0.5 : 0.6) : face.tone === 'in' ? mix(base, t.accent, white ? 0.18 : 0.3) : face.tone === 'off' && white ? '#cfccc6' : base;
  const lit = !down && (on || picked);
  // a pressed key goes darker, in its own color
  const bg = down ? mix(tint, '#000000', white ? 0.4 : 0.7) : lit ? t.accent : tint;
  const ink = lit ? t.accentText : white ? '#1c1b20' : '#f7f5f0';
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={T.name(T.fromMidi(m), 1)}
      accessibilityState={{ selected: down || on || picked }}
      onAccessibilityTap={() => (keyDown(`a${m}`, m), setTimeout(() => keyUp(`a${m}`), 700))}
      testID={`key-${m}`}
      style={[styles.key, { left: x, width: w, height: h, backgroundColor: bg, borderWidth: down && !white ? 1.5 : StyleSheet.hairlineWidth, borderColor: down && !white ? t.accent : white ? '#b9b5ad' : '#000', zIndex: white ? 1 : 2, pointerEvents: 'none' }]}
    >
      {!!face.t && (
        <Text style={{ color: alpha(ink, 0.85), fontSize: white ? 12 : 10, fontWeight: '700' }} numberOfLines={1} allowFontScaling={false}>
          {face.t}
        </Text>
      )}
    </View>
  );
});

/** How many white keys fit. */
export const whitesFor = (width: number, wide: number) => Math.max(4, Math.min(36, Math.floor(width / wide)));

export function Keyboard({ height = 132 }: { height?: number }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const { lo, held, glow, making } = usePiano();
  const faces = useFaces();
  const box = useRef<ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });
  const fingers = useRef(new Map<string, number>());

  const wide = useSettings((s) => s.piano.wide);
  const count = whitesFor(width, wide);
  const ww = width / count;
  const keys = useMemo(() => {
    const out: { m: number; x: number; w: number; h: number }[] = [];
    let i = 0;
    for (let m = lo; m <= 108 && (i < count || !isWhite(m)); m++) {
      if (isWhite(m)) out.push({ m, x: i++ * ww, w: ww - 1, h: height });
      else if (i < count) out.push({ m, x: i * ww - ww * 0.31, w: ww * 0.62, h: height * 0.62 });
    }
    return out;
  }, [lo, count, ww, height]);

  const at = (x: number, y: number): number | null => {
    const kx = x - origin.current.x;
    const ky = y - origin.current.y;
    if (kx < 0 || kx > width || ky < -20 || ky > height + 20) return null;
    const hit = (k: { x: number; w: number }) => kx >= k.x && kx <= k.x + k.w + 1;
    return (keys.find((k) => !isWhite(k.m) && ky < k.h && hit(k)) ?? keys.find((k) => isWhite(k.m) && hit(k)))?.m ?? null;
  };
  const measure = () => box.current?.measureInWindow((x, y) => (origin.current = { x, y }));
  const latest = useRef({ at, keys });
  latest.current = { at, keys };
  const handlers = useMemo(
    () =>
      touchHandlers({
        down: (p) => {
          measure();
          const m = latest.current.at(p.x, p.y);
          if (m === null) return;
          fingers.current.set(p.id, m);
          keyDown(p.id, m);
        },
        // sliding plays each key it reaches (not while choosing a macro's notes, or with held notes)
        move: (p) => {
          const was = fingers.current.get(p.id);
          if (was === undefined || usePiano.getState().making || useSettings.getState().piano.hold) return;
          const m = latest.current.at(p.x, p.y);
          if (m === null || m === was) return;
          fingers.current.set(p.id, m);
          keyDown(p.id, m);
        },
        up: (id) => {
          fingers.current.delete(id);
          keyUp(id);
        },
      }),
    []
  );

  return (
    <View
      ref={box}
      onLayout={(e) => (setWidth(e.nativeEvent.layout.width), measure())}
      style={[{ height }, Platform.OS === 'web' && ({ touchAction: 'none', userSelect: 'none', cursor: 'pointer' } as object)]}
      testID="keyboard"
      {...handlers}
    >
      {width > 0 && keys.map((k) => <Key key={k.m} {...k} face={faces(k.m)} down={!!held[k.m]} on={glow.includes(k.m)} picked={!!making?.notes.includes(k.m)} t={t} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  key: { position: 'absolute', top: 0, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6 },
});
