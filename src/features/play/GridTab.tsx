/** Eight notes of the scale and three drums, over sixteen steps, going round and round. */
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../../ui/motion';
import { drumAt, isLooping, noteAt, setLiveInstrument, startLoop, stopLoop } from '../../audio/live';
import { chordNotes, smoothTo } from '../../core/audio/patterns';
import type { DrumName } from '../../core/studio/phrase';
import { clearGrid, freshGrid, GRID_PRESETS, gridToMelody, rowMidi, setCell, STEPS, surprise, type Grid } from '../../core/studio/loop';
import { plainSymbol, T } from '../../core/studio/theory';
import { useSettings } from '../../store/settings';
import { useSong } from '../../store/song';
import { choose } from '../../ui/Dialogs';
import { Button, IconButton, Row, SectionTitle, Slider, ToggleRow } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';
import { melodyToSection, targetName } from '../chords/addChords';
import { setPiano, usePiano } from '../piano/store';
import { playKey } from './key';
import { songFrom } from './songFrom';

const DRUMS: [DrumName, string, number][] = [['hat', 'Hat', 2], ['snare', 'Snare', 1], ['kick', 'Kick', 0]];
const KIT: DrumName[] = ['kick', 'snare', 'hat'];
const CELL = 30;

/** the scale the grid climbs: every note of the chromatic scale would only give half an octave */
const gridScale = (scale: string) => (scale === 'chromatic' ? 'major' : scale);

export function GridTab() {
  const t = useTheme();
  const p = useSettings((s) => s.piano);
  const doc = useSong((s) => s.doc);
  const g = p.grid;
  const scale = gridScale(p.scale);
  const size = T.scale(scale).degs.length;
  const key = playKey({ ...p, scale });
  const undo = useRef<Grid[]>([]);
  const [undos, setUndos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState<number | null>(null);

  const put = (grid: Grid) => setPiano({ grid });
  const edit = (grid: Grid) => {
    undo.current = [...undo.current.slice(-39), g];
    setUndos(undo.current.length);
    put(grid);
  };
  useEffect(() => () => stopLoop(), []);

  const play = () => {
    if (isLooping()) return stopLoop();
    setLiveInstrument(useSettings.getState().instrument);
    setPlaying(true);
    let before: number[] | null = null;
    const prefs = () => useSettings.getState().piano;
    startLoop({
      bpm: () => prefs().grid.bpm,
      swing: () => prefs().grid.swing / 100,
      step: (k, at, len) => {
        const q = prefs();
        const i = k % STEPS;
        const inst = useSettings.getState().instrument;
        q.grid.g.forEach((r, row) => r[i] === 'x' && noteAt(rowMidi(row, q.root, gridScale(q.scale)), at, len * 1.5, i % 4 ? 0.66 : 0.78, inst));
        q.grid.d.forEach((r, d) => r[i] === 'x' && drumAt(KIT[d], at, d === 2 && i % 2 ? 0.45 : 0.75));
        const c = q.chords.c;
        if (q.backing && c.length && i % 8 === 0) {
          const chord = chordNotes(plainSymbol(T.tokChord(playKey({ ...q, scale: gridScale(q.scale) }).root, c[Math.floor(k / 8) % c.length]).sym), 'strings');
          before = smoothTo(before, chord);
          before.slice(1).forEach((m) => noteAt(m, at, len * 7.6, 0.42, 'strings'));
          if (chord.length) noteAt(chord[0], at, len * 5, 0.7, 'bass');
        }
      },
      onStep: (k) => {
        const q = prefs();
        const i = k % STEPS;
        setNow(i);
        usePiano.setState({ glow: q.grid.g.flatMap((r, row) => (r[i] === 'x' ? [rowMidi(row, q.root, gridScale(q.scale))] : [])) });
      },
      onStop: () => {
        setPlaying(false);
        setNow(null);
        usePiano.setState({ glow: [] });
      },
    });
  };

  const toggle = (part: 'g' | 'd', row: number, i: number) => {
    const on = g[part][row][i] !== 'x';
    edit(setCell(g, part, row, i, on));
    if (!on || playing) return;
    if (part === 'd') drumAt(KIT[row]);
    else noteAt(rowMidi(row, p.root, scale), 0, 0.3, 0.8, useSettings.getState().instrument);
  };
  const cells = (part: 'g' | 'd', row: number, label: string) => (
    <View key={part + row} style={{ flexDirection: 'row' }}>
      {[...g[part][row]].map((c, i) => {
        const on = c === 'x';
        return (
          <Pressable key={i} onPress={() => toggle(part, row, i)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${label} step ${i + 1}`} testID={`cell-${part}${row}-${i}`} style={styles.cell}>
            <View style={{ flex: 1, borderRadius: 6, backgroundColor: on ? (part === 'd' ? t.accent2 : t.accent) : i % 4 < 2 ? t.surface2 : t.surface, borderWidth: now === i ? 2 : 0, borderColor: t.text }} />
          </Pressable>
        );
      })}
    </View>
  );
  const rows = [7, 6, 5, 4, 3, 2, 1, 0];
  const melody = () => gridToMelody(g, p.root, scale);
  const empty = !g.g.some((r) => r.includes('x'));

  return (
    <View style={{ gap: space.sm }}>
      <Text style={{ color: t.textDim, marginTop: space.sm }}>
        {key.name.split(' ')[0]} {T.scale(scale).name.toLowerCase()}. Change the key or scale and the tune follows.
      </Text>
      <View style={{ flexDirection: 'row' }} testID="grid">
        <View style={{ width: 46 }}>
          {rows.map((r) => (
            <Text key={r} style={[styles.label, { color: r % size ? t.textDim : t.accent }]}>
              {T.name(T.fromMidi(rowMidi(r, p.root, scale)), 1)}
            </Text>
          ))}
          <View style={{ height: space.sm }} />
          {DRUMS.map(([, n]) => (
            <Text key={n} style={[styles.label, { color: t.textDim }]}>
              {n}
            </Text>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
          <View>
            {rows.map((r) => cells('g', r, T.name(T.fromMidi(rowMidi(r, p.root, scale)), 1)))}
            <View style={{ height: space.sm }} />
            {DRUMS.map(([, n, r]) => cells('d', r, n))}
          </View>
        </ScrollView>
      </View>
      <Row style={{ flexWrap: 'wrap' }}>
        <Button kind="primary" icon={playing ? 'stop' : 'play'} title={playing ? 'Stop' : 'Play'} onPress={play} testID="grid-play" />
        <IconButton
          icon="arrow-undo"
          label="Undo"
          disabled={!undos}
          onPress={() => {
            const x = undo.current.pop();
            setUndos(undo.current.length);
            if (x) put({ ...g, g: x.g, d: x.d });
          }}
          testID="grid-undo"
        />
        <Button compact icon="sparkles-outline" title="Surprise me" onPress={() => edit(surprise(g, size))} testID="grid-surprise" />
        <Button
          compact
          title="Patterns"
          icon="list-outline"
          onPress={async () => {
            const x = await choose('Start from a pattern', GRID_PRESETS.map((q) => ({ label: `${q.name} (${T.scale(q.scale).name.toLowerCase()})`, value: q.name })));
            const q = GRID_PRESETS.find((y) => y.name === x);
            if (!q) return;
            edit({ ...freshGrid(q), swing: g.swing });
            setPiano({ scale: q.scale });
          }}
          testID="grid-presets"
        />
        <Button compact title="Clear" onPress={() => edit(clearGrid(g))} testID="grid-clear" />
      </Row>
      <Text style={{ color: t.textDim, fontSize: font.small }}>Tempo {g.bpm}</Text>
      <Slider value={(g.bpm - 40) / 180} onChange={(v) => put({ ...g, bpm: Math.round(40 + v * 180) })} label="Tempo" testID="grid-bpm" />
      <Text style={{ color: t.textDim, fontSize: font.small }}>Swing {g.swing ? `${g.swing}%` : 'off'}</Text>
      <Slider value={g.swing / 60} onChange={(v) => put({ ...g, swing: Math.round(v * 60) })} label="Swing" testID="grid-swing" />
      <ToggleRow label="Play my chord loop behind it" hint={p.chords.c.length ? undefined : 'Make one under Chords first.'} value={p.backing} onChange={(backing) => setPiano({ backing })} testID="grid-backing" />
      <SectionTitle>Keep it</SectionTitle>
      <Row style={{ flexWrap: 'wrap' }}>
        {doc && <Button compact icon="add" title={`Use as the melody of ${targetName()} of ${doc.song.title || 'Untitled'}`} disabled={empty} onPress={() => void melodyToSection(melody())} testID="grid-to-song" />}
        <Button
          compact
          icon="bulb-outline"
          title="Keep as a new song"
          disabled={empty}
          onPress={() => {
            const c = p.backing ? p.chords.c.map((x) => plainSymbol(T.tokChord(key.root, x).sym)) : [];
            void songFrom({ title: `Loop in ${T.name(key.root)} ${T.scale(scale).name.toLowerCase()}`, bpm: g.bpm, key: key.plain, melody: melody(), chords: c.map((x) => [x]) });
          }}
          testID="grid-keep"
        />
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { width: CELL, height: CELL, padding: 2 },
  label: { height: CELL, lineHeight: CELL, fontSize: 12, fontWeight: '700' },
});
