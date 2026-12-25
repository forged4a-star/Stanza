/**
 * The piano that slides up under any screen. The page above shrinks to make
 * room, so words and chords stay in view while you play.
 */
import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isPhrasing, playPhrase, setLiveInstrument, stopLoop, stopPhrase } from '../../audio/live';
import { parseChord } from '../../core/music/theory';
import { eventsToMelody } from '../../core/studio/loop';
import { plainSymbol, T } from '../../core/studio/theory';
import { useSettings } from '../../store/settings';
import { useSong } from '../../store/song';
import { useDialogs } from '../../ui/Dialogs';
import { Button, Chip, IconButton, Row } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { appendBars, melodyToSection, targetName } from '../chords/addChords';
import { SoundPicker } from '../chords/SoundPicker';
import { Staff } from '../studio/Staff';
import { Keyboard, TYPING } from './Keyboard';
import { Macros } from './Macros';
import { closePiano, keyDown, keyUp, releaseAll, setHold, setPiano, shiftOctave, toggleRecording, usePiano } from './store';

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

function Dock({ song, fixed }: { song: boolean; fixed: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const making = usePiano((s) => !!s.making);
  const listening = usePiano((s) => !!s.listener);
  const p = useSettings((s) => s.piano);
  const [more, setMore] = useState(false);
  useTyping();
  useEffect(() => () => useDialogs.setState({ lift: 0 }), []);
  return (
    <View onLayout={(e) => useDialogs.setState({ lift: e.nativeEvent.layout.height })} style={[{ backgroundColor: t.surface, borderTopLeftRadius: t.r.lg, borderTopRightRadius: t.r.lg, paddingTop: space.xs, paddingBottom: insets.bottom, gap: space.xs }, { boxShadow: '0 -8px 30px rgba(0,0,0,0.25)' } as object]} testID="piano">
      <View style={{ paddingHorizontal: space.md, gap: space.xs, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
        {!making && !listening && <Readout song={song} fixed={fixed} more={more} onMore={() => setMore(!more)} />}
        {more && !making && !listening && (
          <ScrollView style={{ maxHeight: height * 0.24 }} contentContainerStyle={{ gap: space.sm, paddingBottom: space.sm }} testID="piano-more">
            <SoundPicker />
            <Row style={{ flexWrap: 'wrap' }}>
              <Chip label="Hold notes" selected={p.hold} onPress={() => setHold(!p.hold)} testID="piano-hold" />
              {(['names', 'degrees', ...(Platform.OS === 'web' ? ['typing'] : []), 'none'] as const).map((l) => (
                <Chip key={l} label={{ names: 'Note names', degrees: 'Scale steps', typing: 'Typing keys', none: 'No labels' }[l as 'names']} selected={p.labels === l} onPress={() => setPiano({ labels: l as 'names' })} testID={`labels-${l}`} />
              ))}
            </Row>
            <Take song={song} />
          </ScrollView>
        )}
        <Row style={{ gap: 0, marginHorizontal: -space.sm }}>
          {!making && <IconButton icon="chevron-back" label="Lower keys" onPress={() => shiftOctave(-1)} testID="octave-down" />}
          <View style={{ flex: 1, paddingHorizontal: making ? space.sm : 0 }}>{!listening && <Macros />}</View>
          {!making && <IconButton icon="chevron-forward" label="Higher keys" onPress={() => shiftOctave(1)} testID="octave-up" />}
        </Row>
      </View>
      <Keyboard height={Math.max(96, Math.min(150, height * 0.17))} />
    </View>
  );
}

/** What you just played: its name, its notes on the staff, and a way into the song. */
function Readout({ song, fixed, more, onMore }: { song: boolean; fixed: boolean; more: boolean; onMore: () => void }) {
  const t = useTheme();
  const last = usePiano((s) => s.last);
  const hasDoc = useSong((s) => !!s.doc);
  const d = useMemo(() => (last.length ? T.detect(last) : null), [last]);
  const staff = useMemo(() => {
    if (!d) return null;
    const lo = Math.min(...last);
    const clef = lo < 55 ? (Math.max(...last) >= 60 ? ('grand' as const) : ('bass' as const)) : ('treble' as const);
    return { clef, items: [{ n: d.notes, d: 'w' }], min: 110, title: `${d.title} on the staff` };
  }, [d, last]);
  const chord = d?.kind === 'chord' ? plainSymbol(d.title) : null;
  return (
    <Row style={{ minHeight: 64, gap: space.xs }}>
      <View style={{ flex: 1 }}>
        <Text style={[{ color: d ? t.text : t.textDim }, displayText(t, d ? 26 : 17)]} numberOfLines={1} accessibilityLiveRegion="polite" testID="piano-name">
          {d ? d.title : 'Play something'}
        </Text>
        <Text style={{ color: t.textDim, fontSize: font.small }} numberOfLines={2} testID="piano-notes">
          {d ? `${d.notes.map((n) => T.name(n)).join(' ')} · ${d.sub}` : 'It tells you what it is.'}
        </Text>
      </View>
      {staff && <Staff opts={staff} height={60} />}
      {song && hasDoc && chord && parseChord(chord) && <IconButton icon="add-circle-outline" label={`Add ${chord} to ${targetName()}`} color={t.accent} onPress={() => appendBars([chord])} testID="piano-add" />}
      {!!last.length && <IconButton icon="refresh" label="Hear it again" onPress={() => (releaseAll(), playPhrase([{ t: 0, m: last, dur: 1.6, strum: 0.025 }]))} testID="piano-again" />}
      <IconButton icon={more ? 'chevron-down' : 'options-outline'} label={more ? 'Fewer controls' : 'Sound, labels and recording'} onPress={onMore} testID="piano-options" />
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
