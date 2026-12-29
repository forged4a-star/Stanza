/** A line's stretch of tape: small bars running down beside the words. Tap to hear it go round. */
import { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type HostInstance } from 'react-native';
import { barsOf, packLevels, PER_SEC, phrases, swell, type Clip } from '../../core/page/tape';
import { alpha } from '../../ui/color';
import { Pressable } from '../../ui/motion';
import { useTheme } from '../../ui/theme';
import { mic } from '../capture/capture';
import { scrollBus } from '../editor/scrollBus';
import { deckAt, useDeck, useLevels } from './deck';

/** the bars, and the whole column (bars, then a little air before the words) */
const TAPE_W = 40;
export const TAPE_COLUMN = 52;
const STEP = 6;
/** the microphone is read about this often */
const READS_PER_SEC = 12.5;

const countFor = (height: number) => Math.max(3, Math.floor((height - 4) / STEP));

function Bars({ bars, lit, on, off }: { bars: number[]; lit: number; on: string; off: string }) {
  return (
    <>
      {bars.map((v, i) => (
        <View key={i} style={{ height: 3, borderRadius: 2, width: Math.round(5 + v * (TAPE_W - 5)), backgroundColor: i <= lit ? on : off }} />
      ))}
    </>
  );
}

interface StripProps {
  lineId: string;
  clip: Clip;
  durationMs: number;
  height: number;
  label: string;
  onPress: (lineId: string) => void;
}

export const TapeStrip = memo(function TapeStrip({ lineId, clip, durationMs, height, label, onPress }: StripProps) {
  const t = useTheme();
  const box = useRef<HostInstance>(null);
  const levels = useLevels((s) => s[clip.recordingId]);
  const mode = useDeck((s) => (s.lineId === lineId ? s.mode : null));
  const [lit, setLit] = useState(-1);
  const n = countFor(height);
  useEffect(() => {
    if (!mode) return setLit(-1);
    const id = setInterval(() => {
      const at = deckAt();
      setLit(at === null ? -1 : Math.floor(((at - clip.from) / (clip.to - clip.from)) * n));
    }, 90);
    return () => clearInterval(id);
  }, [mode, clip, n]);
  // listening to the whole page: keep the line that is heard in sight
  useEffect(() => {
    if (mode !== 'all') return;
    box.current?.measureInWindow((_x, y, _w, h) => {
      if (y + h > scrollBus.visibleBottom() - 60 || y < 80) scrollBus.by(y - 220);
    });
  }, [mode]);
  return (
    <View ref={box} style={[styles.box, { height }]}>
      <Pressable
        fixed
        onPress={() => onPress(lineId)}
        {...({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object)}
        style={[styles.col, { flex: 1 }]}
        accessibilityRole="button"
        accessibilityLabel={mode === 'loop' ? 'Stop repeating' : `Hear ${label} again and again`}
        testID={`tape-${lineId}`}
      >
        <Bars bars={barsOf(levels, durationMs, clip, n)} lit={lit} on={t.accent} off={mode ? alpha(t.accent, 0.45) : alpha(t.text, 0.3)} />
      </Pressable>
    </View>
  );
});

/** something read from the microphone, a few times a second */
function useLive<T>(read: () => T): T {
  const [v, setV] = useState(read);
  const now = useRef(read);
  now.current = read;
  useEffect(() => {
    const id = setInterval(() => setV(now.current()), 160);
    return () => clearInterval(id);
  }, []);
  return v;
}

/** Tape running in beside the line it is being sung onto. */
export function LiveStrip({ height }: { height: number }) {
  const t = useTheme();
  const n = countFor(height);
  const bars = useLive(() => {
    const last = mic.all.slice(-n * 2);
    return Array.from({ length: n }, (_, i) => swell(Math.max(last[i * 2] ?? 0, last[i * 2 + 1] ?? 0), 0.95));
  });
  return (
    <View style={[styles.box, styles.col, { height }]} testID="tape-live">
      <Bars bars={bars} lit={n} on={t.accent} off={t.accent} />
    </View>
  );
}

/** Tape running in at the end of the page, a new row for each phrase. */
export function LivePhrases({ row }: { row: number }) {
  const t = useTheme();
  const parts = useLive(() => {
    const ms = Math.max(1, (mic.all.length / READS_PER_SEC) * 1000);
    const levels = packLevels(mic.all, ms);
    return phrases(levels, ms).map((p) => barsOf(levels, ms, p, Math.min(countFor(row), Math.max(1, Math.ceil(((p.to - p.from) / 1000) * PER_SEC * 0.5)))));
  });
  // the newest row stays in sight
  useEffect(() => scrollBus.by(400), [parts.length]);
  return (
    <View testID="tape-live">
      {parts.map((bars, i) => (
        <View key={i} style={[styles.box, styles.col, { height: row }]}>
          <Bars bars={bars} lit={bars.length} on={t.accent} off={t.accent} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: TAPE_COLUMN },
  col: { justifyContent: 'space-evenly', alignItems: 'flex-start' },
});
