/** A take's waveform with two handles to choose the part used. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';
import { decodeStored } from '../../audio/decode';
import { alpha } from '../../ui/color';
import { useTheme } from '../../ui/theme';

export function peaksOf(samples: Float32Array, bins: number): number[] {
  const out = new Array(bins).fill(0);
  const per = Math.max(1, Math.floor(samples.length / bins));
  let max = 1e-9;
  for (let b = 0; b < bins; b++) {
    let m = 0;
    for (let i = b * per; i < Math.min(samples.length, (b + 1) * per); i++) m = Math.max(m, Math.abs(samples[i]));
    out[b] = m;
    max = Math.max(max, m);
  }
  return out.map((v) => v / max);
}

export function Waveform({ file, duration, start, end, onChange, testID }: { file: string; duration: number; start: number; end: number; onChange: (start: number, end: number) => void; testID?: string }) {
  const t = useTheme();
  const [peaks, setPeaks] = useState<number[]>([]);
  const [w, setW] = useState(0);
  useEffect(() => {
    let dead = false;
    void decodeStored(file)
      .then((pcm) => !dead && setPeaks(peaksOf(pcm.samples, 120)))
      .catch(() => setPeaks([]));
    return () => {
      dead = true;
    };
  }, [file]);
  const ref = useRef({ start, end, w, duration, onChange });
  ref.current = { start, end, w, duration, onChange };
  const handle = (which: 'start' | 'end') =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => (grabbed.current = which === 'start' ? ref.current.start : ref.current.end),
      onPanResponderMove: (_, g) => {
        const r = ref.current;
        if (!r.w || !r.duration) return;
        const v = Math.max(0, Math.min(r.duration, grabbed.current + (g.dx / r.w) * r.duration));
        if (which === 'start') r.onChange(Math.min(v, r.end - 0.5), r.end);
        else r.onChange(r.start, Math.max(v, r.start + 0.5));
      },
    });
  const grabbed = useRef(0);
  const startPan = useMemo(() => handle('start'), []); // eslint-disable-line react-hooks/exhaustive-deps
  const endPan = useMemo(() => handle('end'), []); // eslint-disable-line react-hooks/exhaustive-deps
  const x = (s: number) => (duration ? (s / duration) * w : 0);
  return (
    <View style={{ height: 72, borderRadius: t.r.md, backgroundColor: t.surface2, overflow: 'hidden' }} onLayout={(e) => setW(e.nativeEvent.layout.width)} testID={testID}>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: '100%' }}>
        {peaks.map((p, i) => (
          <View key={i} style={{ flex: 1, height: `${Math.max(4, p * 90)}%`, marginHorizontal: 0.5, borderRadius: 1, backgroundColor: alpha(t.text, 0.35) }} />
        ))}
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: x(start), width: Math.max(0, x(end) - x(start)), backgroundColor: alpha(t.accent, 0.22) }} />
      <View {...startPan.panHandlers} style={{ position: 'absolute', top: 0, bottom: 0, left: x(start) - 12, width: 24, alignItems: 'center' }} accessibilityLabel="Start of the part used" testID="trim-start">
        <View style={{ width: 4, flex: 1, backgroundColor: t.accent, borderRadius: 2 }} />
      </View>
      <View {...endPan.panHandlers} style={{ position: 'absolute', top: 0, bottom: 0, left: x(end) - 12, width: 24, alignItems: 'center' }} accessibilityLabel="End of the part used" testID="trim-end">
        <View style={{ width: 4, flex: 1, backgroundColor: t.accent, borderRadius: 2 }} />
      </View>
    </View>
  );
}
