/**
 * The video preview: draws one frame of the render plan — background, clip,
 * lyrics, flash — scaled down to fit the screen. Clips play through a small
 * pool of video players so the next clip is already loaded when a cut comes.
 * During very short "burst" cuts a phone cannot switch videos that fast, so
 * the preview shows a still frame (where one can be made); the export uses
 * the real moving frames.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { layoutLine, LOOKS, reflow, type Placed } from '../../core/video/looks';
import { fontFor } from '../../core/video/measure';
import { measurer } from '../../video/textMeasure';
import type { RenderPlan } from '../../core/video/plan';
import { HEIGHT, WIDTH, type ClipRef } from '../../core/video/types';
import { clipUri } from '../../video/media';
import { stillFrame } from '../../video/stills';

const POOL = 3;

export function Preview({ plan, time, playing, width, solid, clips }: { plan: RenderPlan | null; time: number; playing: boolean; width: number; solid: string; clips: ClipRef[] }) {
  const k = width / WIDTH;
  const height = (width * HEIGHT) / WIDTH;
  const safeTime = Number.isFinite(time) ? time : 0;
  const frameIndex = plan && plan.frames.length ? Math.min(plan.frames.length - 1, Math.max(0, Math.floor(safeTime * plan.fps))) : 0;
  const frame = plan?.frames[frameIndex] ?? null;

  // each line laid out once per plan, at full size
  const layouts = useMemo<Placed[][]>(
    () =>
      plan
        ? plan.lines.map((l) => {
            const look = LOOKS[l.look];
            return layoutLine(l.words, measurer(look), look);
          })
        : [],
    [plan]
  );

  // growing words push their neighbours aside (the same rule as the export)
  const shifts = useMemo(() => {
    const m = new Map<number, number[]>();
    if (!frame || !plan) return m;
    const scales = new Map<number, number[]>();
    for (const w of frame.words) {
      if (!scales.has(w.line)) scales.set(w.line, new Array(plan.lines[w.line].words.length).fill(1));
      scales.get(w.line)![w.word] = Math.max(1, w.scale);
    }
    for (const [li, sc] of scales) if (layouts[li]) m.set(li, reflow(layouts[li], sc));
    return m;
  }, [frame, plan, layouts]);

  const transparent = solid === 'transparent';
  return (
    <View
      style={[styles.frame, { width, height, backgroundColor: transparent ? '#8a8a8a' : solid }]}
      testID="preview-frame"
      accessibilityLabel="Video preview"
    >
      {transparent && <Text style={styles.clear}>Transparent</Text>}
      {plan?.background === 'clips' && plan.frames.length > 0 && <ClipLayer plan={plan} frameIndex={frameIndex} playing={playing} width={width} height={height} clips={clips} />}
      {frame?.words.map((w) => {
        const line = plan!.lines[w.line];
        const placed = layouts[w.line]?.[w.word];
        if (!placed) return null;
        const shift = shifts.get(w.line)?.[w.word] ?? 0;
        const look = LOOKS[line.look];
        const size = placed.size * k;
        return (
          <Text
            key={`${w.line}-${w.word}`}
            style={{
              position: 'absolute',
              left: (placed.x + w.dx + shift) * k,
              top: (placed.y + w.dy) * k - size * 0.65,
              fontSize: size,
              lineHeight: size * 1.3,
              color: w.colour,
              opacity: w.alpha,
              fontFamily: fontFor(look, w.weight),
              transform: [{ scale: w.scale }, { rotate: `${w.rot}deg` }],
              textShadowColor: w.glow ? w.colour : 'rgba(0,0,0,0.55)',
              textShadowRadius: w.glow ? 18 * k + 6 : look.shadow ? 8 * k + 2 : 0,
              textShadowOffset: { width: 0, height: look.shadow && !w.glow ? 2 : 0 },
            }}
            numberOfLines={1}
          >
            {line.words[w.word]}
          </Text>
        );
      })}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#ffffff', opacity: frame?.flash ?? 0 }]} testID="preview-flash" />
    </View>
  );
}

function ClipLayer({ plan, frameIndex, playing, width, height, clips }: { plan: RenderPlan; frameIndex: number; playing: boolean; width: number; height: number; clips: ClipRef[] }) {
  const frame = plan.frames[frameIndex];
  const c = frame.clip;
  const p0 = useVideoPlayer(null, (pl) => void (pl.muted = true));
  const p1 = useVideoPlayer(null, (pl) => void (pl.muted = true));
  const p2 = useVideoPlayer(null, (pl) => void (pl.muted = true));
  const players: VideoPlayer[] = [p0, p1, p2];
  const slots = useRef<(number | null)[]>(new Array(POOL).fill(null));
  const used = useRef<number[]>(new Array(POOL).fill(0));
  const [uris, setUris] = useState<Record<number, string>>({});
  const [still, setStill] = useState<string | null>(null);

  // resolve playable URIs once
  useEffect(() => {
    let dead = false;
    void Promise.all(clips.map((x, i) => clipUri(x.file).then((u) => [i, u] as const).catch(() => null))).then((pairs) => {
      if (dead) return;
      const m: Record<number, string> = {};
      for (const p of pairs) if (p) m[p[0]] = p[1];
      setUris(m);
    });
    return () => {
      dead = true;
    };
  }, [clips]);

  const slotFor = (clip: number): number => {
    const have = slots.current.indexOf(clip);
    if (have >= 0) return have;
    const lru = used.current.indexOf(Math.min(...used.current));
    slots.current[lru] = clip;
    if (uris[clip]) players[lru].replace({ uri: uris[clip] });
    return lru;
  };

  const ref = clips[c?.index ?? -1];
  const isVideo = ref?.kind === 'video';
  const burst = useMemo(() => {
    if (!c) return false;
    // a cut shorter than 0.2 s: look ahead for the same clip ending
    let n = 0;
    for (let i = frameIndex; i < plan.frames.length && plan.frames[i].clip?.index === c.index; i++) n++;
    let m = 0;
    for (let i = frameIndex; i >= 0 && plan.frames[i].clip?.index === c.index; i--) m++;
    return (n + m - 1) / plan.fps < 0.2;
  }, [plan, frameIndex, c]);

  const active = c && isVideo && !burst ? slotFor(c.index) : -1;
  useEffect(() => {
    if (active < 0 || !c) return;
    used.current[active] = Date.now();
    const pl = players[active];
    if (Math.abs(pl.currentTime - c.sourceTime) > 0.35 || !playing) pl.currentTime = c.sourceTime;
    if (playing) pl.play();
    else pl.pause();
    players.forEach((x, i) => i !== active && x.pause());
  }, [active, c?.index, playing, frameIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  // stills for bursts (phone only; the browser keeps the last frame)
  useEffect(() => {
    if (!burst || !c || !uris[c.index] || !isVideo) return setStill(null);
    let dead = false;
    void stillFrame(uris[c.index], c.sourceTime).then((u) => !dead && setStill(u));
    return () => {
      dead = true;
    };
  }, [burst, c?.index, Math.round((c?.sourceTime ?? 0) * 10)]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!c) return null;
  const transform = [{ translateX: (c.tx * width) / WIDTH }, { translateY: (c.ty * height) / HEIGHT }, { scale: c.zoom }];
  return (
    <View style={[StyleSheet.absoluteFill, { transform }]} pointerEvents="none">
      {players.map((pl, i) => (
        <VideoView key={i} player={pl} nativeControls={false} contentFit="cover" style={[StyleSheet.absoluteFill, { opacity: i === active ? 1 : 0 }]} />
      ))}
      {ref?.kind === 'photo' && uris[c.index] && <Image source={{ uri: uris[c.index] }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
      {burst && still && <Image source={{ uri: still }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
      {c.fadeFrom && clips[c.fadeFrom.index]?.kind === 'photo' && uris[c.fadeFrom.index] && (
        <Image source={{ uri: uris[c.fadeFrom.index] }} style={[StyleSheet.absoluteFill, { opacity: c.fadeFrom.amount }]} resizeMode="cover" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: 14, alignSelf: 'center' },
  clear: { position: 'absolute', top: 8, left: 10, color: '#fff', fontSize: 11, opacity: 0.8, ...(Platform.OS === 'web' ? {} : {}) },
});
