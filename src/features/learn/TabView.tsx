/** Guitar and bass tab, and drum grids: press play and the note or column that is sounding lights up. */
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { plain } from '../../core/studio/content';
import { grooveLength, groovePhrase, MARKS, parseTab, ROW_NAMES, STRINGS, tabPhrase, TUNING_NAMES, type GrooveSpec, type TabSpec } from '../../core/studio/tab';
import type { DrumName } from '../../core/studio/phrase';
import { T } from '../../core/studio/theory';
import { alpha } from '../../ui/color';
import { cardStyle, Icon } from '../../ui/kit';
import { Pressable } from '../../ui/motion';
import { font, space, useTheme } from '../../ui/theme';
import { hear, Rich } from './parts';

const NAMES = 18;
const LINE = 22;

function Play({ onPress, label }: { onPress: () => void; label: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID="tab-play" style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.sm, minHeight: 44, borderRadius: 22, paddingHorizontal: space.lg, backgroundColor: t.accent }}>
      <Icon name="play" size={18} color={t.accentText} />
      <Text style={{ color: t.accentText, fontSize: font.body, fontWeight: '700' }}>Play</Text>
    </Pressable>
  );
}

export function TabView({ b, wide }: { b: TabSpec & { cap?: string }; wide: number }) {
  const t = useTheme();
  const [hit, setHit] = useState<number | null>(null);
  const on = b.on ?? 'guitar';
  const bars = useMemo(() => {
    let n = 0;
    return parseTab(b.tab).map((bar) => bar.map((x) => ({ ...x, i: n++ })));
  }, [b.tab]);
  const marks = [...new Set(bars.flat().flatMap((x) => x.notes.flatMap((n) => (n.mark ? [n.mark] : []))))];
  const muted = bars.flat().some((x) => x.notes.some((n) => n.fret === null));
  const strings = STRINGS[on];
  const labels = bars.flat().some((x) => x.label);
  const inner = wide - space.lg * 2 - NAMES;
  return (
    <View style={{ gap: space.sm }} testID="tab">
      <View style={[cardStyle(t, { padded: true }), { gap: space.lg }]}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg, columnGap: space.sm }} accessible accessibilityRole="image" accessibilityLabel={`Tab. ${b.cap ? plain(b.cap) : 'Press play to hear it.'}`}>
          {bars.map((bar, k) => {
            // a long note gets more room, but never so much that a bar runs off a phone
            const need = bar.map((x) => Math.max(24, 16 + x.beats * 22, x.label ? x.label.length * 8 + 6 : 0));
            const sum = need.reduce((a, c) => a + c, 0);
            const fit = Math.min(1.25, inner / sum);
            const each = need.map((w) => w * fit);
            return (
              <View key={k} style={{ flexDirection: 'row' }}>
                <View style={{ width: NAMES, paddingTop: labels ? 20 : 0 }}>
                  {strings.map((s, i) => (
                    <Text key={i} style={{ height: LINE, lineHeight: LINE, fontSize: 12, color: t.textDim }}>
                      {s}
                    </Text>
                  ))}
                </View>
                <View>
                  {labels && (
                    <View style={{ flexDirection: 'row', height: 20 }}>
                      {bar.map((x, i) => (
                        <Text key={i} numberOfLines={1} style={{ width: each[i], textAlign: 'center', fontSize: 12, fontWeight: '700', color: t.accent }}>
                          {x.label ?? ''}
                        </Text>
                      ))}
                    </View>
                  )}
                  <View style={{ flexDirection: 'row', borderLeftWidth: 1, borderRightWidth: 1, borderColor: alpha(t.text, 0.3) }}>
                    {bar.map((x, i) => (
                      <View key={i} style={{ width: each[i], backgroundColor: hit === x.i ? alpha(t.accent, 0.28) : 'transparent' }}>
                        {strings.map((_, s) => {
                          const n = x.notes.find((y) => y.string === s + 1);
                          return (
                            <View key={s} style={{ height: LINE, alignItems: 'center', justifyContent: 'center' }}>
                              <View style={{ position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: alpha(t.text, 0.22) }} />
                              {n && (
                                <Text style={{ color: t.text, fontSize: 14, lineHeight: 18, fontWeight: '700', backgroundColor: t.surface, paddingHorizontal: 2, borderRadius: 4 }}>
                                  {n.fret ?? '×'}
                                  {n.mark ? MARKS[n.mark].sign : ''}
                                </Text>
                              )}
                            </View>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
        <Play label="Play this tab" onPress={() => hear(tabPhrase(b), setHit, on === 'bass' ? 'bass' : 'electric')} />
      </View>
      {!!TUNING_NAMES[on] && <Text style={{ color: t.accent, fontSize: font.small + 1, fontWeight: '700' }} testID="tab-tuning">Tuning: {TUNING_NAMES[on]}, {[...strings].reverse().join(' ')}</Text>}
      {(marks.length > 0 || muted) && <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>{[...marks.map((m) => `${MARKS[m].sign} ${MARKS[m].means}`), ...(muted ? ['× muted hit'] : [])].join('   ')}</Text>}
      {b.cap && <Rich html={b.cap} style={{ color: t.textDim, fontSize: 15, lineHeight: 22 }} />}
    </View>
  );
}

const ORDER: DrumName[] = ['crash', 'ride', 'open', 'hat', 'wood', 'tom', 'snare', 'floor', 'kick'];

export function GrooveView({ b, wide }: { b: GrooveSpec & { cap?: string }; wide: number }) {
  const t = useTheme();
  const [hit, setHit] = useState<number | null>(null);
  const n = grooveLength(b);
  const per = b.per ?? 4;
  const row = b.row ?? 16;
  const name = 46;
  const cell = Math.min(32, (wide - space.lg * 2 - name) / row);
  const bass = b.bass?.split(' ');
  const rows = ORDER.filter((k) => b.groove[k]);
  const col = (i: number) => ({ width: cell, height: 28, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: hit === i ? alpha(t.accent, 0.28) : Math.floor((i % row) / per) % 2 ? 'transparent' : alpha(t.text, 0.05) });
  const title = (x: string) => <Text style={{ width: name, color: t.textDim, fontSize: 13 }}>{x}</Text>;
  return (
    <View style={{ gap: space.sm }} testID="groove">
      <View style={[cardStyle(t, { padded: true }), { gap: space.lg }]}>
        <View style={{ gap: space.lg }} accessible accessibilityRole="image" accessibilityLabel={`Drum pattern. ${b.cap ? plain(b.cap) : 'Press play to hear it.'}`}>
          {Array.from({ length: Math.ceil(n / row) }, (_, l) => {
            const at = Array.from({ length: Math.min(row, n - l * row) }, (_x, i) => l * row + i);
            return (
              <View key={l}>
                <View style={{ flexDirection: 'row' }}>
                  {title('')}
                  {at.map((i) => (
                    <Text key={i} style={{ width: cell, textAlign: 'center', fontSize: 12, color: t.textDim }}>
                      {(i % row) % per ? '' : (i % row) / per + 1}
                    </Text>
                  ))}
                </View>
                {rows.map((k) => (
                  <View key={k} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {title(ROW_NAMES[k])}
                    {at.map((i) => {
                      const c = b.groove[k]![i];
                      const size = (c === 'X' ? 0.86 : c === 'x' ? 0.58 : 0.5) * Math.min(cell, 22);
                      return <View key={i} style={col(i)}>{c !== '.' && c && <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c === 'o' ? 'transparent' : t.accent, borderWidth: c === 'o' ? 1.5 : 0, borderColor: t.accent }} />}</View>;
                    })}
                  </View>
                ))}
                {bass && (
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {title('Bass')}
                    {at.map((i) => (
                      <View key={i} style={col(i)}>
                        {bass[i] !== '.' && <Text style={{ color: t.text, fontSize: 13, fontWeight: '700' }}>{T.name(T.parse(bass[i]))}</Text>}
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
        <Play label="Play this pattern" onPress={() => hear(groovePhrase(b, (x) => T.midi(T.parse(x))), setHit, 'bass')} />
      </View>
      {b.cap && <Rich html={b.cap} style={{ color: t.textDim, fontSize: 15, lineHeight: 22 }} />}
    </View>
  );
}
