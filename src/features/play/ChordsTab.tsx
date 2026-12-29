/** Every chord of the key on pads, and a loop of the ones you like. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../../ui/motion';
import { startTransport, stopTransport } from '../../audio/engine';
import { noteAt, noteOff, noteOn, setLiveInstrument, stopLoop, stopPhrase } from '../../audio/live';
import { arrange } from '../../core/band/arrange';
import { renderBass } from '../../core/band/bass';
import { renderDrum } from '../../core/band/drums';
import { chordNotes, PATTERNS, smoothTo } from '../../core/audio/patterns';
import { customPatternId } from '../../core/audio/strums';
import type { MixClick } from '../../core/audio/mixdown';
import type { SongDoc } from '../../core/model';
import { PROGRESSIONS, suggestNext } from '../../core/music/suggest';
import { parseKey } from '../../core/music/theory';
import type { ChordLoop } from '../../core/studio/pianoPrefs';
import { plainSymbol, T } from '../../core/studio/theory';
import { useSettings } from '../../store/settings';
import { useSong } from '../../store/song';
import { choose } from '../../ui/Dialogs';
import { Button, Chip, IconButton, Row, SectionTitle, Segmented, Slider } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { FN_COLOURS } from '../chords/ChordPicker';
import { appendBars, targetName } from '../chords/addChords';
import { CircleOfFifths } from '../chords/CircleOfFifths';
import { copyWithToast } from '../export/exportActions';
import { setPiano, usePiano } from '../piano/store';
import { touchHandlers } from '../piano/touch';
import { playKey } from './key';
import { songFrom } from './songFrom';
import { romanToken } from './tokens';

/** chords per bar: two half bars, one, or one over two bars */
export function loopBars(names: string[], len: 4 | 8 | 16): string[][] {
  if (len === 8) return names.map((c) => [c]);
  if (len === 16) return names.flatMap((c) => [[c], [c]]);
  const out: string[][] = [];
  for (let i = 0; i < names.length; i += 2) out.push(names.slice(i, i + 2));
  return out;
}

/** drums and bass for a loose loop, from the same band the songs use */
export function loopBand(bars: string[][], bpm: number, on: { bass: boolean; drums: boolean }) {
  const doc = { song: { bpm, timeSig: [4, 4], capo: 0 }, sections: [{ id: 'l', kind: 'verse', bars: bars.map((chords) => ({ chords })) }] } as unknown as SongDoc;
  const a = arrange(doc, { feel: 'pop', energy: { l: 'mid' }, mute: { drums: false, bass: false, chords: true }, level: { drums: 1, bass: 1, chords: 0 }, chordSound: 'piano' });
  return (sr: number): MixClick[] => {
    const out: MixClick[] = [];
    if (on.drums) for (const h of a.drums) out.push({ time: h.time, accent: false, gain: h.gain * 0.5, sound: renderDrum(h.kind, sr) });
    if (on.bass)
      for (const b of a.bass) {
        const s = renderBass(b.midi, sr);
        const n = Math.min(s.length, Math.floor(b.dur * sr));
        const cut = s.slice(0, n);
        const fade = Math.min(n, Math.floor(sr * 0.03));
        for (let i = 0; i < fade; i++) cut[n - 1 - i] *= i / fade;
        out.push({ time: b.time, accent: false, gain: b.gain * 0.5, sound: cut });
      }
    return out;
  };
}

export function ChordsTab() {
  const t = useTheme();
  const p = useSettings((s) => s.piano);
  const { pattern, customStrums, instrument, smooth } = useSettings();
  const doc = useSong((s) => s.doc);
  const loop = p.chords;
  const key = playKey(p);
  const D = T.DIATONIC[key.minor ? 'minor' : 'major'];
  const pads = D[loop.sevenths ? 'sev' : 'tri'];
  const undo = useRef<string[][]>([]);
  const [undos, setUndos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [bar, setBar] = useState<number | null>(null);
  const prev = useRef<number[] | null>(null);
  const names = loop.c.map((x) => plainSymbol(T.tokChord(key.root, x).sym));

  const put = (x: Partial<ChordLoop>) => setPiano({ chords: { ...useSettings.getState().piano.chords, ...x } });
  const edit = (c: string[]) => {
    undo.current = [...undo.current.slice(-39), loop.c];
    setUndos(undo.current.length);
    put({ c });
  };

  // what tends to come next, from the last chord in the loop
  const likely = useMemo(() => {
    const k = parseKey(key.plain);
    return new Map((k ? suggestNext(names[names.length - 1] ?? null, k).slice(0, 3) : []).map((s) => [s.chord, s]));
  }, [key.plain, names[names.length - 1]]);

  const play = () => {
    stopLoop();
    stopPhrase();
    const bars = loopBars(names, loop.len);
    const ok = startTransport(
      bars.map((chords) => ({ chords })),
      { bpm: loop.bpm, timeSig: [4, 4], pattern, customStrums, instrument, metronome: false, loop: true, smooth, band: loopBand(bars, loop.bpm, loop), onBar: setBar, onEnd: () => setPlaying(false) }
    );
    setPlaying(!!ok);
  };
  const stop = () => {
    stopTransport();
    setPlaying(false);
    setBar(null);
  };
  useEffect(() => stop, []);
  // a change while it plays is heard at once
  const sound = JSON.stringify([names, loop.len, loop.bpm, loop.bass, loop.drums, pattern, instrument, smooth]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    if (!playing) return;
    if (!names.length) return stop();
    const tm = setTimeout(play, 150);
    return () => clearTimeout(tm);
  }, [sound]);

  const press = (id: string, name: string) => {
    setLiveInstrument(instrument);
    const notes = chordNotes(name, instrument);
    const v = smooth && instrument !== 'acoustic' && instrument !== 'electric' ? smoothTo(prev.current, notes) : notes;
    prev.current = v;
    v.forEach((m, i) => (i ? noteOn(`${id}:${i}`, m, { vel: 0.68 }) : noteOn(`${id}:0`, m, { vel: 0.6 })));
    usePiano.setState({ last: v, glow: v });
    return v.length;
  };
  const lift = (id: string) => {
    for (let i = 0; i < 8; i++) noteOff(`${id}:${i}`);
    usePiano.setState({ glow: [] });
  };
  const tap = (tok: string) => {
    if (loop.add) edit([...loop.c, tok]);
  };
  const perBar = loop.len === 4 ? 2 : 1;
  const nowAt = bar === null ? null : loop.len === 16 ? Math.floor(bar / 2) : bar * perBar;

  return (
    <View style={{ gap: space.sm }}>
      <Row style={{ marginTop: space.sm }}>
        <Text style={[{ color: t.text, flex: 1 }, displayText(t, 24)]} testID="pads-key">
          {key.name}
        </Text>
        <Chip label="Triads" selected={!loop.sevenths} onPress={() => put({ sevenths: false })} testID="pads-triads" />
        <Chip label="Sevenths" selected={loop.sevenths} onPress={() => put({ sevenths: true })} testID="pads-sevenths" />
      </Row>
      <View style={styles.grid} testID="pads">
        {pads.map((tok) => {
          const c = T.tokChord(key.root, tok);
          const s = likely.get(plainSymbol(c.sym));
          return <Pad key={tok} sym={c.sym} sub={T.roman(tok, key.minor)} hint={s?.fn} color={s ? FN_COLOURS[s.fn] : undefined} onDown={(id) => press(id, plainSymbol(c.sym))} onUp={lift} onTap={() => tap(tok)} />;
        })}
      </View>
      <SectionTitle>Colour chords</SectionTitle>
      <View style={styles.grid}>
        {D.extra.map(([tok, note]) => {
          const c = T.tokChord(key.root, tok);
          return <Pad key={tok} sym={c.sym} sub={`${T.roman(tok, key.minor)} · ${note}`} onDown={(id) => press(id, plainSymbol(c.sym))} onUp={lift} onTap={() => tap(tok)} />;
        })}
      </View>
      <Row style={{ flexWrap: 'wrap' }}>
        <Chip label="Tapping adds to the loop" selected={loop.add} onPress={() => put({ add: !loop.add })} testID="pads-add" />
      </Row>

      <SectionTitle>Chord loop</SectionTitle>
      {loop.c.length === 0 ? (
        <Text style={{ color: t.textDim }}>Tap chords above, or start from a ready-made one.</Text>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }} testID="loop-chords">
          {loop.c.map((tok, i) => {
            const c = T.tokChord(key.root, tok);
            const on = nowAt !== null && i >= nowAt && i < nowAt + perBar;
            return (
              <Pressable
                key={i}
                onPress={async () => {
                  const x = await choose(c.sym, [{ label: 'Hear it', value: 'hear' }, ...(i ? [{ label: 'Move earlier', value: 'left' }] : []), ...(i < loop.c.length - 1 ? [{ label: 'Move later', value: 'right' }] : []), { label: 'Remove', value: 'del', danger: true }]);
                  const next = [...loop.c];
                  if (x === 'hear') chordNotes(names[i], instrument).forEach((m) => noteAt(m, 0, 1.4, 0.68, instrument));
                  else if (x === 'del') (next.splice(i, 1), edit(next));
                  else if (x) {
                    const j = i + (x === 'left' ? -1 : 1);
                    [next[i], next[j]] = [next[j], next[i]];
                    edit(next);
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel={`Chord ${i + 1}: ${c.sym}. Change it`}
                testID={`loop-${i}`}
                style={[styles.slot, { backgroundColor: on ? t.accent : t.surface2 }]}
              >
                <Text style={{ color: on ? t.accentText : t.text, fontWeight: '700', fontSize: font.body }}>{c.sym}</Text>
                <Text style={{ color: on ? t.accentText : t.textDim, fontSize: font.tiny }}>{T.roman(tok, key.minor)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <Row style={{ flexWrap: 'wrap' }}>
        <Button kind="primary" icon={playing ? 'stop' : 'play'} title={playing ? 'Stop' : 'Play loop'} disabled={!names.length} onPress={playing ? stop : play} testID="loop-play" />
        <IconButton
          icon="arrow-undo"
          label="Undo"
          disabled={!undos}
          onPress={() => {
            const c = undo.current.pop();
            setUndos(undo.current.length);
            if (c) put({ c });
          }}
          testID="loop-undo"
        />
        <Button
          compact
          title="Ready-made"
          icon="list-outline"
          onPress={async () => {
            const mode = key.minor ? 'minor' : 'major';
            const sorted = [...PROGRESSIONS].sort((a, b) => Number(b.mode === mode) - Number(a.mode === mode));
            const x = await choose('Ready-made progressions', sorted.map((q) => ({ label: `${q.name}: ${q.roman.join(' ')}`, value: q.name })));
            const q = PROGRESSIONS.find((y) => y.name === x);
            if (!q) return;
            if (q.mode !== mode) setPiano({ scale: q.mode });
            edit(q.roman.map((r) => romanToken(r, q.mode)));
          }}
          testID="loop-ready"
        />
        <Button compact title="Rotate" disabled={loop.c.length < 2} onPress={() => edit([...loop.c.slice(1), loop.c[0]])} testID="loop-rotate" />
        <Button compact title="Clear" disabled={!loop.c.length} onPress={() => edit([])} testID="loop-clear" />
      </Row>
      <Text style={{ color: t.textDim, fontSize: font.small }}>Tempo {loop.bpm}</Text>
      <Slider value={(loop.bpm - 40) / 180} onChange={(v) => put({ bpm: Math.round(40 + v * 180) })} label="Loop tempo" testID="loop-bpm" />
      <Segmented
        value={String(loop.len)}
        onChange={(v) => put({ len: Number(v) as 4 | 8 | 16 })}
        options={[
          { value: '4', label: 'Half a bar each' },
          { value: '8', label: 'One bar each' },
          { value: '16', label: 'Two bars each' },
        ]}
        testID="loop-len"
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        <Chip label="Bass" selected={loop.bass} onPress={() => put({ bass: !loop.bass })} testID="loop-bass" />
        <Chip label="Drums" selected={loop.drums} onPress={() => put({ drums: !loop.drums })} testID="loop-drums" />
        <Chip label="Smooth changes" selected={smooth} onPress={() => useSettings.getState().set({ smooth: !smooth })} testID="loop-smooth" />
      </View>
      <SectionTitle>Rhythm</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        {[...PATTERNS, ...customStrums.map((c) => ({ id: customPatternId(c), label: `★ ${c.name}` }))].map((x) => (
          <Chip key={x.id} label={x.label} selected={pattern === x.id} onPress={() => useSettings.getState().set({ pattern: x.id })} testID={`rhythm-${x.id}`} />
        ))}
      </View>
      {names.length > 0 && (
        <Row style={{ flexWrap: 'wrap', marginTop: space.sm }}>
          {doc && <Button compact icon="add" title={`Add to ${targetName()} of ${doc.song.title || 'Untitled'}`} onPress={() => appendBars(names)} testID="loop-to-song" />}
          <Button compact icon="bulb-outline" title="Keep as a new song" onPress={() => void songFrom({ title: `${key.name}: ${loop.c.map((x) => T.roman(x, key.minor)).join(' ')}`.slice(0, 60), bpm: loop.bpm, key: key.plain, chords: loopBars(names, loop.len) })} testID="loop-keep" />
          <Button compact icon="copy-outline" title="Copy as text" onPress={() => void copyWithToast(`${key.name}, ${loop.bpm} BPM\n${names.join(' | ')}\n${loop.c.map((x) => T.roman(x, key.minor)).join(' | ')}`, 'Copied')} testID="loop-copy" />
        </Row>
      )}

      <SectionTitle>Circle of fifths</SectionTitle>
      <View style={{ alignItems: 'center' }}>
        <CircleOfFifths
          keySig={parseKey(key.plain)}
          size={320}
          selected={key.plain}
          onTap={(c) => {
            const k = parseKey(c);
            if (k) setPiano({ root: k.tonic, scale: k.mode });
          }}
        />
        <Text style={{ color: t.textDim, fontSize: font.small }}>Tap a key: the pads and the loop move with you.</Text>
      </View>
    </View>
  );
}

function Pad({ sym, sub, hint, color, onDown, onUp, onTap }: { sym: string; sub: string; hint?: string; color?: string; onDown: (id: string) => void; onUp: (id: string) => void; onTap: () => void }) {
  const t = useTheme();
  const [on, setOn] = useState(false);
  const latest = useRef({ onDown, onUp, onTap });
  latest.current = { onDown, onUp, onTap };
  const start = useRef<{ x: number; y: number } | null>(null);
  const handlers = useMemo(
    () =>
      touchHandlers({
        down: (p) => {
          start.current = p;
          setOn(true);
          latest.current.onDown(`pad${sym}${p.id}`);
        },
        // a scroll that began on a pad is not a tap
        move: (p) => {
          if (start.current && Math.hypot(p.x - start.current.x, p.y - start.current.y) > 14) start.current = null;
        },
        up: (id) => {
          setOn(false);
          latest.current.onUp(`pad${sym}${id}`);
          if (start.current) latest.current.onTap();
          start.current = null;
        },
      }),
    [sym]
  );
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${sym}, ${sub}${hint ? `, likely next: ${hint}` : ''}`}
      onAccessibilityTap={() => {
        onDown(`pad${sym}a`);
        setTimeout(() => onUp(`pad${sym}a`), 900);
        onTap();
      }}
      testID={`pad-${sym}`}
      style={[styles.pad, { backgroundColor: on ? t.accent : t.surface2, borderColor: color ?? 'transparent' }]}
      {...handlers}
    >
      <Text style={{ color: on ? t.accentText : t.text, fontWeight: '700', fontSize: 19 }} selectable={false}>
        {sym}
      </Text>
      <Text style={{ color: on ? t.accentText : t.textDim, fontSize: font.small, textAlign: 'center' }} selectable={false} numberOfLines={2}>
        {sub}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pad: { flexGrow: 1, flexBasis: 88, minHeight: 72, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center', padding: 6 },
  slot: { minWidth: 58, minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm },
});
