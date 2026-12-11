/**
 * The timeline under the preview: clips, words, intensity and look lanes.
 * Drag a word to move it, drag its right edge to stretch it, tap it for its
 * accent. Tap a line's intensity block for the line's settings. Long-press
 * the look lane to change the look from that moment on.
 */
import { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { planCuts } from '../../core/video/cuts';
import { intensityOf } from '../../core/video/intensity';
import type { VideoLine } from '../../core/video/lyrics';
import type { VideoProject, WordTiming } from '../../core/video/types';
import { alpha } from '../../ui/color';
import { font, useTheme } from '../../ui/theme';

/** Where along an element a press landed. Browsers do not always fill locationX; offsetX is the same thing there. */
export function localX(e: GestureResponderEvent): number {
  const n = e.nativeEvent as unknown as { locationX?: number; offsetX?: number };
  if (Number.isFinite(n.locationX)) return n.locationX as number;
  if (Number.isFinite(n.offsetX)) return n.offsetX as number;
  return 0;
}

export const PPS = 100; // pixels per second at zoom 1 (1 px = 0.01 s)
const LANE = 34;
/** words alternate between two rows, so a word moved right up against its neighbour can still be tapped */
const WORDS_LANE = 52;
const ROW = 23;
const LABEL_W = 56;

export interface TimelineProps {
  project: VideoProject;
  lines: VideoLine[];
  duration: number;
  time: number;
  zoom: number;
  onSeek: (t: number) => void;
  onTimings: (t: WordTiming[]) => void;
  onWord: (lineId: string, word: number) => void;
  onLine: (lineId: string) => void;
  onShiftAt: (t: number) => void;
  onShift: (index: number) => void;
  onClips: () => void;
}

export function Timeline(props: TimelineProps) {
  const t = useTheme();
  const { project, lines, duration, time, zoom } = props;
  const pps = PPS * zoom;
  const width = Math.max(1, duration * pps);
  const cuts = useMemo(() => planCuts(project, duration, project.timings), [project, duration]);
  const spans = useMemo(
    () =>
      lines
        .map((l, li) => {
          const ts = project.timings.filter((x) => x.lineId === l.lineId);
          if (!ts.length) return null;
          return { l, li, start: Math.min(...ts.map((x) => x.start)), end: Math.max(...ts.map((x) => x.end)) };
        })
        .filter(Boolean) as { l: VideoLine; li: number; start: number; end: number }[],
    [lines, project.timings]
  );

  const pressTime = (e: GestureResponderEvent) => Math.max(0, Math.min(duration, localX(e) / pps));
  const press = useRef({ at: 0, x: 0 });

  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: LABEL_W, paddingTop: 18 }}>
        {['Clips', 'Words', 'Energy', 'Look'].map((n) => (
          <Text key={n} style={{ height: (n === 'Words' ? WORDS_LANE : LANE) + 6, color: t.textDim, fontSize: font.tiny, textAlignVertical: 'center', lineHeight: (n === 'Words' ? WORDS_LANE : LANE) + 6 }}>
            {n}
          </Text>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ width: width + 40, paddingRight: 40 }}>
        <View style={{ width }}>
          {/* ruler: tap to move the playhead */}
          <Pressable onPress={(e) => props.onSeek(pressTime(e))} style={{ height: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }} testID="timeline-ruler">
            {Array.from({ length: Math.floor(duration) + 1 }, (_, s) => (
              <Text key={s} style={{ position: 'absolute', left: s * pps + 2, top: 1, color: t.textFaint, fontSize: 10 }}>
                {s % (zoom < 0.75 ? 5 : 1) === 0 ? `${s}s` : ''}
              </Text>
            ))}
          </Pressable>

          {/* clips */}
          <Pressable onPress={props.onClips} style={[styles.lane, { backgroundColor: t.surface2 }]} testID="timeline-clips">
            {cuts.map((c, i) => (
              <View key={i} style={{ position: 'absolute', left: c.start * pps, width: Math.max(1, (c.end - c.start) * pps - 1), top: 3, bottom: 3, borderRadius: 4, backgroundColor: t.palette[c.clip % t.palette.length] }} />
            ))}
            {!cuts.length && <Text style={{ color: t.textFaint, fontSize: font.small, padding: 6 }}>{project.background === 'clips' ? 'Tap to add clips' : 'No clips in an overlay'}</Text>}
          </Pressable>

          {/* words */}
          <View style={[styles.lane, { height: WORDS_LANE, backgroundColor: t.surface2 }]} testID="timeline-words">
            {lines.map((l, li) =>
              l.words.map((w, wi) => {
                const tm = project.timings.find((x) => x.lineId === l.lineId && x.word === wi);
                if (!tm) return null;
                return <WordChip key={`${li}-${wi}`} li={li} wi={wi} text={w.text} timing={tm} pps={pps} props={props} accent={project.words.find((x) => x.lineId === l.lineId && x.word === wi)?.accent} />;
              })
            )}
          </View>

          {/* intensity per line */}
          <View style={[styles.lane, { backgroundColor: t.surface2 }]} testID="timeline-intensity">
            {spans.map(({ l, li, start, end }) => {
              const v = intensityOf(project, l.lineId);
              const st = project.lines.find((x) => x.lineId === l.lineId);
              return (
                <Pressable
                  key={l.lineId}
                  onPress={() => props.onLine(l.lineId)}
                  style={{ position: 'absolute', left: start * pps, width: Math.max(18, (end - start) * pps), bottom: 2, height: 6 + (LANE - 10) * (v / 100), borderRadius: 4, backgroundColor: alpha(t.accent, 0.25 + 0.6 * (v / 100)) }}
                  accessibilityRole="button"
                  accessibilityLabel={`Line ${li + 1} settings, intensity ${v}`}
                  testID={`line-label-${li}`}
                >
                  {(st?.confidence ?? 1) < 0.5 && <View style={[styles.dot, { backgroundColor: t.warn }]} testID={`check-line-${li}`} />}
                </Pressable>
              );
            })}
          </View>

          {/* look shifts: long-press to add one at that moment */}
          <Pressable
            onPressIn={(e) => (press.current = { at: Date.now(), x: localX(e) })}
            onLongPress={() => props.onShiftAt(Math.max(0, Math.min(duration, press.current.x / pps)))}
            delayLongPress={450}
            style={[styles.lane, { backgroundColor: t.surface2 }]}
            testID="timeline-look"
          >
            {[...project.shifts]
              .map((s, i) => ({ s, i }))
              .map(({ s, i }) => (
                <Pressable key={i} onPress={() => props.onShift(i)} style={[styles.diamond, { left: s.at * pps - 8, backgroundColor: t.accent }]} accessibilityLabel={`Look changes to ${s.look} at ${s.at.toFixed(1)} s`} testID={`shift-${i}`} />
              ))}
            {!project.shifts.length && <Text style={{ color: t.textFaint, fontSize: font.small, padding: 6 }}>Hold to change the look from here</Text>}
          </Pressable>

          {/* playhead */}
          <View pointerEvents="none" style={{ position: 'absolute', left: time * pps, top: 0, bottom: 0, width: 2, backgroundColor: t.record }} />
        </View>
      </ScrollView>
    </View>
  );
}

function WordChip({ li, wi, text, timing, pps, props, accent }: { li: number; wi: number; text: string; timing: WordTiming; pps: number; props: TimelineProps; accent?: string }) {
  const t = useTheme();
  const [drag, setDrag] = useState<{ start: number; end: number } | null>(null);
  const live = drag ?? timing;
  const ref = useRef({ timing, pps, props });
  ref.current = { timing, pps, props };

  /** neighbours' starts limit how far a word can move */
  const limits = () => {
    const all = [...ref.current.props.project.timings].sort((a, b) => a.start - b.start);
    const i = all.findIndex((x) => x.lineId === timing.lineId && x.word === timing.word);
    const prev = all[i - 1];
    const next = all[i + 1];
    return { lo: prev ? prev.start + 0.05 : 0, hi: next ? next.start - 0.05 : ref.current.props.duration - 0.05 };
  };
  const commit = (next: { start: number; end: number }) => {
    const p = ref.current.props;
    p.onTimings(p.project.timings.map((x) => (x.lineId === timing.lineId && x.word === timing.word ? { ...x, start: round(next.start), end: round(next.end) } : x)));
  };

  const move = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 3,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
          const { timing: tm, pps: s } = ref.current;
          const { lo, hi } = limits();
          const len = tm.end - tm.start;
          const start = Math.max(lo, Math.min(hi, tm.start + g.dx / s));
          setDrag({ start, end: start + len });
        },
        onPanResponderRelease: (_, g) => {
          const { timing: tm, pps: s } = ref.current;
          if (Math.abs(g.dx) < 4) {
            setDrag(null);
            ref.current.props.onWord(tm.lineId, tm.word);
            return;
          }
          const { lo, hi } = limits();
          const len = tm.end - tm.start;
          const start = Math.max(lo, Math.min(hi, tm.start + g.dx / s));
          commit({ start, end: start + len });
          setDrag(null);
        },
      }),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const stretch = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
          const { timing: tm, pps: s } = ref.current;
          setDrag({ start: tm.start, end: Math.max(tm.start + 0.05, tm.end + g.dx / s) });
        },
        onPanResponderRelease: (_, g) => {
          const { timing: tm, pps: s } = ref.current;
          commit({ start: tm.start, end: Math.max(tm.start + 0.05, tm.end + g.dx / s) });
          setDrag(null);
        },
      }),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const w = Math.max(26, (live.end - live.start) * pps);
  return (
    <View
      {...move.panHandlers}
      style={{ position: 'absolute', left: live.start * pps, width: w, top: 3 + (wi % 2) * (ROW + 1), height: ROW, borderRadius: 6, backgroundColor: accent ? alpha(t.accent, 0.85) : alpha(t.text, 0.12), borderWidth: 1, borderColor: accent ? t.accent : t.border, justifyContent: 'center', paddingHorizontal: 4 }}
      accessibilityRole="button"
      accessibilityLabel={`${text}, starts at ${live.start.toFixed(2)} s${accent ? `, ${accent}` : ''}`}
      testID={`word-${li}-${wi}`}
    >
      <Text style={{ color: accent ? t.accentText : t.text, fontSize: 11, fontWeight: '600' }} numberOfLines={1}>
        {text}
      </Text>
      <View {...stretch.panHandlers} style={{ position: 'absolute', right: -4, top: 0, bottom: 0, width: 10 }} accessibilityLabel={`Stretch ${text}`} testID={`word-end-${li}-${wi}`} />
    </View>
  );
}

const round = (v: number) => Math.round(v * 1000) / 1000;

const styles = StyleSheet.create({
  lane: { height: LANE, marginTop: 6, borderRadius: 6 },
  dot: { position: 'absolute', top: -4, right: -4, width: 9, height: 9, borderRadius: 5 },
  diamond: { position: 'absolute', top: (LANE - 16) / 2, width: 16, height: 16, transform: [{ rotate: '45deg' }], borderRadius: 3 },
});

