/** Pick a key and scale: the piano lights up, and here is how it sounds and what is made from it. */
import { useMemo, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { playPhrase } from '../../audio/live';
import { phraseOf } from '../../core/studio/phrase';
import { T, type Spelled } from '../../core/studio/theory';
import { useSettings } from '../../store/settings';
import { Chip, Row, SectionTitle, ToggleRow, Button } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { setPiano } from '../piano/store';
import { usePiano } from '../piano/store';
import { Staff } from '../studio/Staff';
import { rootName } from './key';

/** play notes and light them on the piano */
export function hear(groups: (Spelled | Spelled[])[], step = 0.3, onStep?: (i: number | null) => void) {
  playPhrase(phraseOf(groups, { step }), {
    onEvent: (e) => (usePiano.setState({ glow: e.m ?? [] }), onStep?.(e.i ?? null)),
    onEnd: () => (usePiano.setState({ glow: [] }), onStep?.(null)),
  });
}

export function ScaleTab() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const p = useSettings((s) => s.piano);
  const [hit, setHit] = useState<number | null>(null);
  const x = useMemo(() => {
    const s = T.scale(p.scale);
    const r = T.bestRoot(p.root, s.degs);
    const low = { ...r, o: T.pc(r) > 8 ? 3 : 4 };
    const up = [...T.notesOf(low, s.degs), T.add(low, '8')];
    const fits =
      s.degs.length !== 7
        ? []
        : s.degs.flatMap((_, i) => {
            const tri = [0, 2, 4].map((k) => up[(i + k) % 7]);
            const q = ['maj', 'min', 'dim', 'aug'].find((c) => T.chord(c).degs.every((d, j) => T.pc(T.add(tri[0], d)) === T.pc(tri[j])));
            return q ? [{ sym: T.symbol(tri[0], q), notes: T.notesOf({ ...tri[0], o: 4 }, T.chord(q).degs) }] : [];
          });
    const staff = { items: up.map((n, i) => ({ n, d: 'q', label: i === s.degs.length ? '8' : T.prettyDeg(s.degs[i]) })), title: `${s.name} scale` };
    return { s, r, up, fits, staff };
  }, [p.root, p.scale]);
  return (
    <View style={{ gap: space.sm }}>
      <SectionTitle>Key</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        {Array.from({ length: 12 }, (_, pc) => (
          <Chip key={pc} label={rootName(pc)} selected={p.root === pc} onPress={() => setPiano({ root: pc })} testID={`play-root-${pc}`} />
        ))}
      </View>
      <SectionTitle>Scale</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        {T.SCALES.map((s) => (
          <Chip key={s.id} label={s.name} selected={p.scale === s.id} onPress={() => setPiano({ scale: s.id })} testID={`play-scale-${s.id}`} />
        ))}
      </View>
      <ToggleRow label="Only let scale notes sound" value={p.lock} onChange={(lock) => setPiano({ lock })} testID="play-lock" />
      <View style={{ gap: space.sm, marginTop: space.md }}>
        <Text style={[{ color: t.text }, displayText(t, 24)]} accessibilityRole="header" testID="scale-name">
          {T.name(x.r)} {x.s.name.toLowerCase()}
        </Text>
        <Text style={{ color: t.textDim, fontSize: font.body }}>{x.s.mood}</Text>
        <Staff opts={x.staff} hit={hit} height={110} maxWidth={Math.min(width, 760) - space.lg * 2} />
        <Row style={{ flexWrap: 'wrap' }}>
          <Button compact icon="play" title="Hear it go up" onPress={() => hear(x.up, 0.3, setHit)} testID="scale-up" />
          <Button compact icon="play" title="Hear it come down" onPress={() => hear([...x.up].reverse(), 0.3, (i) => setHit(i === null ? null : x.up.length - 1 - i))} testID="scale-down" />
        </Row>
        {x.fits.length > 0 ? (
          <>
            <SectionTitle>Chords made from it</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
              {x.fits.map((f) => (
                <Chip key={f.sym} label={f.sym} onPress={() => hear([f.notes])} testID={`scale-chord-${f.sym}`} />
              ))}
            </View>
          </>
        ) : (
          <Text style={{ color: t.textDim }}>{x.s.id === 'chromatic' ? 'Every chord there is can be found in here.' : 'Too few or too even a set of notes to build the usual seven chords. Play it over a chord on its root instead.'}</Text>
        )}
      </View>
    </View>
  );
}
