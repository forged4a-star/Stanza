/**
 * The piano that slides up under any screen. The page above shrinks to make
 * room, so words and chords stay in view while you play.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { AppState, PanResponder, Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isPhrasing, playPhrase, setLiveInstrument, stopLoop, stopPhrase } from '../../audio/live';
import { parseChord } from '../../core/music/theory';
import { KEY_WIDTHS } from '../../core/studio/pianoPrefs';
import { eventsToMelody } from '../../core/studio/loop';
import { plainSymbol, T } from '../../core/studio/theory';
import { useSettings } from '../../store/settings';
import { useSong } from '../../store/song';
import { useDialogs } from '../../ui/Dialogs';
import { alpha } from '../../ui/color';
import { Button, Chip, IconButton, Row } from '../../ui/kit';
import { Pressable } from '../../ui/motion';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { appendBars, melodyToSection, targetName } from '../chords/addChords';
import { SoundPicker } from '../chords/SoundPicker';
import { Staff } from '../studio/Staff';
import { Keyboard, TYPING, whitesFor } from './Keyboard';
import { Macros } from './Macros';
import { closePiano, keyDown, keyUp, releaseAll, setHold, setPiano, shiftOctave, showFrom, toggleRecording, usePiano, type Drawer } from './store';

export function PianoDock() {
  const path = usePathname();
  const open = usePiano((s) => s.open);
  const always = path === '/play';
  const instrument = useSettings((s) => s.instrument);
  useEffect(() => setLiveInstrument(instrument), [instrument]);
  // no note may outlive the screen it was played on
  useEffect(
    () => () => {
      stopLoop();
      stopPhrase();
      releaseAll();
    },
    [path]
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') return;
      stopLoop();
      stopPhrase();
      releaseAll();
    });
    return () => sub.remove();
  }, []);
  if (!open && !always) return null;
  return <Dock song={path.startsWith('/song/')} fixed={always} />;
}

const DRAWERS: { id: Drawer; label: string; icon: 'albums-outline' | 'volume-medium-outline' | 'resize-outline' | 'ellipse' }[] = [
  { id: 'chords', label: 'My chords', icon: 'albums-outline' },
  { id: 'sound', label: 'Sound', icon: 'volume-medium-outline' },
  { id: 'keys', label: 'Keys', icon: 'resize-outline' },
  { id: 'record', label: 'Record', icon: 'ellipse' },
];
const MIN = 84;

function Dock({ song, fixed }: { song: boolean; fixed: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const making = usePiano((s) => !!s.making);
  const listening = usePiano((s) => !!s.listener);
  const recording = usePiano((s) => s.recording);
  const drawer = usePiano((s) => s.drawer);
  const p = useSettings((s) => s.piano);
  // what is being dragged to, until the finger lifts
  const [drag, setDrag] = useState<number | null>(null);
  const max = height * 0.45;
  const fit = (h: number) => Math.round(Math.max(MIN, Math.min(max, h)));
  const keys = fit(drag ?? (p.tall ? p.tall * height : Math.max(96, Math.min(150, height * 0.17))));
  useTyping();
  useEffect(() => () => useDialogs.setState({ lift: 0 }), []);
  const busy = making || listening;
  return (
    <View onLayout={(e) => useDialogs.setState({ lift: e.nativeEvent.layout.height })} style={[{ backgroundColor: t.surface, borderTopLeftRadius: t.r.lg, borderTopRightRadius: t.r.lg, paddingBottom: insets.bottom }, { boxShadow: '0 -8px 30px rgba(0,0,0,0.25)' } as object]} testID="piano">
      <Grip
        value={keys / height}
        onStart={() => keys}
        onDrag={(h) => setDrag(fit(h))}
        onEnd={(h) => {
          setDrag(null);
          setPiano({ tall: fit(h) / height });
        }}
        onStep={(d) => setPiano({ tall: fit(keys + d * 24) / height })}
      />
      <View style={{ paddingHorizontal: space.md, gap: space.xs, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
        {!busy && <Readout song={song} fixed={fixed} />}
        {!busy && (
          <Row style={{ gap: space.xs }}>
            {DRAWERS.map((d) => {
              const on = drawer === d.id;
              const live = d.id === 'record' && recording;
              return (
                <Pressable
                  key={d.id}
                  onPress={() => usePiano.setState({ drawer: on ? null : d.id })}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: on }}
                  aria-expanded={on}
                  accessibilityLabel={d.label}
                  style={{ flex: 1, minHeight: 44, borderRadius: t.r.md, alignItems: 'center', justifyContent: 'center', gap: 1, backgroundColor: on ? t.surface2 : 'transparent' }}
                  testID={`piano-tab-${d.id}`}
                >
                  <Ionicons name={d.icon} size={17} color={live ? t.danger : on ? t.accent : t.textDim} />
                  <Text style={{ color: on ? t.text : t.textDim, fontSize: 12, fontWeight: on ? '700' : '500' }} numberOfLines={1}>
                    {live ? 'Recording' : d.label}
                  </Text>
                </Pressable>
              );
            })}
          </Row>
        )}
        {(making || (!busy && drawer === 'chords')) && <Macros />}
        {!busy && drawer && drawer !== 'chords' && (
          <ScrollView style={{ maxHeight: height * 0.2, flexGrow: 0 }} contentContainerStyle={{ gap: space.sm, paddingVertical: space.xs }} testID="piano-more">
            {drawer === 'sound' && <SoundPicker />}
            {drawer === 'keys' && <KeyOptions />}
            {drawer === 'record' && <Take song={song} />}
          </ScrollView>
        )}
      </View>
      <Reach />
      <Keyboard height={keys} />
    </View>
  );
}

/** The bar at the top: pull it to make the keys taller or shorter. */
function Grip({ value, onStart, onDrag, onEnd, onStep }: { value: number; onStart: () => number; onDrag: (h: number) => void; onEnd: (h: number) => void; onStep: (d: number) => void }) {
  const t = useTheme();
  const [on, setOn] = useState(false);
  const now = useRef({ onStart, onDrag, onEnd });
  now.current = { onStart, onDrag, onEnd };
  const from = useRef(0);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => ((from.current = now.current.onStart()), setOn(true)),
      onPanResponderMove: (_, g) => now.current.onDrag(from.current - g.dy),
      onPanResponderRelease: (_, g) => (setOn(false), Math.abs(g.dy) > 2 && now.current.onEnd(from.current - g.dy)),
      onPanResponderTerminate: (_, g) => (setOn(false), now.current.onEnd(from.current - g.dy)),
    })
  ).current;
  return (
    <View
      accessible
      role="slider"
      accessibilityLabel="Height of the keys"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      style={[{ height: 28, alignItems: 'center', justifyContent: 'center' }, Platform.OS === 'web' && ({ cursor: 'ns-resize', touchAction: 'none', userSelect: 'none' } as object)]}
      testID="piano-grip"
      {...pan.panHandlers}
    >
      <View pointerEvents="none" style={{ width: on ? 64 : 44, height: 5, borderRadius: 3, backgroundColor: on ? t.accent : t.textFaint }} />
    </View>
  );
}

const LOW = 24;
const HIGH = 108;
/** The whole piano, small: slide the lit part to where you want to play. */
function Reach() {
  const t = useTheme();
  const lo = usePiano((s) => s.lo);
  const making = usePiano((s) => !!s.making);
  const wide = useSettings((s) => s.piano.wide);
  const { width } = useWindowDimensions();
  const [w, setW] = useState(0);
  const wRef = useRef(0);
  wRef.current = w;
  const span = (whitesFor(width, wide) / 7) * 12;
  const spanRef = useRef(span);
  spanRef.current = span;
  const start = useRef(0);
  const go = (x: number) => wRef.current && showFrom(LOW + (x / wRef.current) * (HIGH - LOW) - spanRef.current / 2);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => ((start.current = e.nativeEvent.locationX), go(start.current)),
      onPanResponderMove: (_, g) => go(start.current + g.dx),
    })
  ).current;
  const octaves = (HIGH - LOW) / 12;
  const left = ((lo - LOW) / (HIGH - LOW)) * w;
  return (
    <Row style={{ gap: 0, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
      <IconButton icon="chevron-back" label="Lower keys" disabled={lo <= 24} onPress={() => shiftOctave(-1)} testID="octave-down" />
      <View
        accessible
        role="slider"
        accessibilityLabel="Which part of the piano you see"
        accessibilityValue={{ min: 1, max: 6, now: lo / 12 - 1, text: `From ${T.name(T.fromMidi(lo), 1)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => shiftOctave(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={[{ flex: 1, height: 44, justifyContent: 'center' }, Platform.OS === 'web' && ({ cursor: 'pointer', touchAction: 'none', userSelect: 'none' } as object)]}
        testID="piano-reach"
        {...pan.panHandlers}
      >
        <View pointerEvents="none" style={{ height: 24, borderRadius: 6, overflow: 'hidden', flexDirection: 'row', backgroundColor: t.surface2 }}>
          {Array.from({ length: octaves }, (_, i) => (
            <View key={i} style={{ flex: 1, justifyContent: 'center', paddingLeft: 5, borderLeftWidth: i ? 1 : 0, borderLeftColor: t.border }}>
              <Text style={{ color: t.textDim, fontSize: 11 }} allowFontScaling={false}>
                C{i + 1}
              </Text>
            </View>
          ))}
          <View style={{ position: 'absolute', top: 0, bottom: 0, left, width: Math.min(w - left, (span / (HIGH - LOW)) * w), borderRadius: 6, borderWidth: 2, borderColor: t.accent, backgroundColor: alpha(t.accent, making ? 0.12 : 0.2) }} />
        </View>
      </View>
      <IconButton icon="chevron-forward" label="Higher keys" disabled={lo >= 84} onPress={() => shiftOctave(1)} testID="octave-up" />
    </Row>
  );
}

/** How the keys look and behave. */
function KeyOptions() {
  const t = useTheme();
  const p = useSettings((s) => s.piano);
  const at = KEY_WIDTHS.indexOf(p.wide);
  return (
    <>
      <Row>
        <Text style={{ color: t.text, fontSize: font.body, flex: 1 }}>Key width</Text>
        <Button compact icon="remove" title="Narrower" disabled={at <= 0} onPress={() => setPiano({ wide: KEY_WIDTHS[at - 1] })} testID="keys-narrower" />
        <Button compact icon="add" title="Wider" disabled={at >= KEY_WIDTHS.length - 1} onPress={() => setPiano({ wide: KEY_WIDTHS[at + 1] })} testID="keys-wider" />
      </Row>
      <Row style={{ flexWrap: 'wrap' }}>
        {(['names', 'degrees', ...(Platform.OS === 'web' ? ['typing'] : []), 'none'] as const).map((l) => (
          <Chip key={l} label={{ names: 'Note names', degrees: 'Scale steps', typing: 'Typing keys', none: 'No labels' }[l as 'names']} selected={p.labels === l} onPress={() => setPiano({ labels: l as 'names' })} testID={`labels-${l}`} />
        ))}
        <Chip label="Hold notes" selected={p.hold} onPress={() => setHold(!p.hold)} testID="piano-hold" />
      </Row>
    </>
  );
}

/** What you just played: its name, its notes on the staff, and a way into the song. */
function Readout({ song, fixed }: { song: boolean; fixed: boolean }) {
  const t = useTheme();
  const last = usePiano((s) => s.last);
  const hasDoc = useSong((s) => !!s.doc);
  const d = useMemo(() => (last.length ? T.detect(last) : null), [last]);
  const staff = useMemo(() => {
    if (!d) return null;
    const lo = Math.min(...last);
    const clef = lo < 55 ? (Math.max(...last) >= 60 ? ('grand' as const) : ('bass' as const)) : ('treble' as const);
    return { clef, items: [{ n: d.notes, d: 'w' }], min: 90, title: `${d.title} on the staff` };
  }, [d, last]);
  const chord = d?.kind === 'chord' ? plainSymbol(d.title) : null;
  const add = song && hasDoc && chord && parseChord(chord);
  return (
    <Row style={{ minHeight: 56, gap: space.xs }}>
      <Pressable
        disabled={!last.length}
        onPress={() => (releaseAll(), playPhrase([{ t: 0, m: last, dur: 1.6, strum: 0.025 }]))}
        accessibilityRole="button"
        accessibilityLabel={d ? `${d.title}. Hear it again` : 'Play something'}
        style={{ flex: 1, minHeight: 52, justifyContent: 'center' }}
        testID="piano-again"
      >
        <Text style={[{ color: d ? t.text : t.textDim }, displayText(t, d ? 26 : 17)]} numberOfLines={1} accessibilityLiveRegion="polite" testID="piano-name">
          {d ? d.title : 'Play something'}
        </Text>
        <Text style={{ color: t.textDim, fontSize: font.small }} numberOfLines={1} testID="piano-notes">
          {d ? `${d.notes.map((n) => T.name(n)).join(' ')} · ${d.sub}` : 'It tells you what it is.'}
        </Text>
      </Pressable>
      {staff && !add && <Staff opts={staff} height={52} />}
      {add && <Button compact kind="primary" icon="add" title="Add to song" onPress={() => appendBars([chord])} testID="piano-add" />}
      {!fixed && <IconButton icon="close" label="Close the piano" onPress={closePiano} testID="piano-close" />}
    </Row>
  );
}

function Take({ song }: { song: boolean }) {
  const { recording, take } = usePiano();
  const doc = useSong((s) => s.doc);
  const [playing, setPlaying] = useState(false);
  return (
    <Row style={{ flexWrap: 'wrap' }}>
      <Button compact icon={recording ? 'stop' : 'ellipse'} title={recording ? 'Stop' : 'Record what I play'} onPress={toggleRecording} testID="piano-record" />
      {take && !recording && (
        <Button
          compact
          icon={playing ? 'stop' : 'play'}
          title={playing ? 'Stop' : 'Play it back'}
          onPress={() => {
            if (playing && isPhrasing()) return stopPhrase();
            setPlaying(true);
            playPhrase(take.map((e) => ({ t: e.t, m: [e.m], dur: e.dur })), { onEnd: () => setPlaying(false) });
          }}
          testID="piano-take"
        />
      )}
      {take && !recording && song && doc && <Button compact icon="add" title={`Use as the melody of ${targetName()}`} onPress={() => void melodyToSection(eventsToMelody(take, 60 / doc.song.bpm / 4))} testID="piano-melody" />}
    </Row>
  );
}

/** On a computer, the letter keys play. */
function useTyping() {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const typing = (e: KeyboardEvent) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '') || (e.target as HTMLElement)?.isContentEditable;
    const press = (e: KeyboardEvent) => {
      const n = TYPING[e.key.toLowerCase()];
      if (n === undefined || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      keyDown(`pc${n}`, usePiano.getState().lo + 12 + n);
    };
    const lift = (e: KeyboardEvent) => {
      const n = TYPING[e.key.toLowerCase()];
      if (n !== undefined) keyUp(`pc${n}`);
    };
    window.addEventListener('keydown', press);
    window.addEventListener('keyup', lift);
    window.addEventListener('blur', releaseAll);
    return () => {
      window.removeEventListener('keydown', press);
      window.removeEventListener('keyup', lift);
      window.removeEventListener('blur', releaseAll);
    };
  }, []);
}
