/**
 * The open song on the quiet page: its words, the record button, and at most
 * two words beside it. Everything else is behind the title.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, Platform, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type HostInstance, type ScrollViewInstance } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SectionKind, SectionWithLines, SongDoc } from '../../core/model';
import { getDb } from '../../db/client';
import { getWorld } from '../../db/worlds';
import { flushSaves, useSong } from '../../store/song';
import { useSettings } from '../../store/settings';
import { currentWorldId, useWorldId } from '../../store/world';
import { useCollab } from '../../collab/collab';
import { alpha } from '../../ui/color';
import { toast } from '../../ui/Dialogs';
import { FONT_FAMILIES, QUIET_ITALIC } from '../../ui/fontFamilies';
import { Pressable } from '../../ui/motion';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';
import { cancelCapture, startCapture, stopCapture, useCapturePhase, useCaptureSeconds, useOwnCaptureControls } from '../capture/capture';
import { ChordSheetView } from '../chords/ChordSheetView';
import { caret } from '../editor/LyricLine';
import { scrollBus } from '../editor/scrollBus';
import { MelodyRoll, openMelody, useMelodyUI } from '../melody/MelodyRoll';
import { Behind, type BehindId } from './Behind';
import { LyricPage, type PageType } from './LyricPage';
import { RecordSun } from './RecordSun';

const BAR = 136;
const BAR_TYPING = 72;

/** The words are the biggest thing here: larger than elsewhere, unless you chose a size. */
function usePageType(): PageType {
  const t = useTheme();
  const custom = useSettings((s) => s.custom);
  return useMemo(() => {
    const f = custom.lyricFont ? t.lyric : { fontFamily: FONT_FAMILIES.display.regular };
    const fontSize = custom.lyricSize ? t.lyric.fontSize : 22;
    const spacing = custom.lineSpacing ?? 1.5;
    return { fontFamily: f.fontFamily, fontSize, lineHeight: Math.round(fontSize * spacing) };
  }, [t, custom]);
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

interface Props {
  doc: SongDoc;
  names: string[];
  visible: boolean;
  /** top edge of the keyboard, or null */
  kbTop: number | null;
  kbCover: number;
  takes: number;
  chordLabel: (c: string) => string;
  onRecord: () => void;
  onName: (sectionId: string) => void;
  onLine: (lineId: string) => void;
  onPick: (id: BehindId) => void;
  onOther: () => void;
}

export function SongPageView({ doc, names, visible, kbTop, kbCover, takes, chordLabel, onRecord, onName, onLine, onPick, onOther }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const type = usePageType();
  const focus = useSong((s) => s.focus);
  const failing = useSong((s) => s.saveState === 'error');
  const chordSheet = useSettings((s) => s.chordSheet);
  const phase = useCapturePhase();
  const seconds = useCaptureSeconds();
  const melodyOpen = useMelodyUI((s) => s.open);
  const live = useCollab((c) => c.status);
  const peers = useCollab((c) => c.peers.length);
  const comments = useCollab((c) => c.comments.filter((x) => !x.resolved).length);
  const [behind, setBehind] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [barW, setBarW] = useState(Math.min(winW, 760));
  const world = useWorldName();
  useOwnCaptureControls(visible && !behind);

  // on the web there is no keyboard to ask about: writing is typing
  const typing = Platform.OS === 'web' ? editing !== null : kbTop !== null;
  const recording = phase === 'recording';
  const barH = typing ? BAR_TYPING : BAR + insets.bottom;

  // ---- scrolling, and keeping the caret in view
  const scroll = useRef<ScrollViewInstance>(null);
  const area = useRef<HostInstance>(null);
  const y = useRef(0);
  const frame = useRef({ top: 0, bottom: winH });
  const measure = () => area.current?.measureInWindow((_x, top, _w, h) => (frame.current = { top, bottom: top + h }));
  useEffect(() => {
    if (!visible) return;
    scrollBus.by = (dy) => scroll.current?.scrollTo({ y: Math.max(0, y.current + dy), animated: true });
    scrollBus.visibleBottom = () => (kbTop ?? winH) - (kbTop === null ? BAR : BAR_TYPING);
  }, [visible, kbTop, winH]);

  // ---- a blank song is ready to be typed in; the button is right there if you would rather sing
  const songId = doc.song.id;
  useEffect(() => {
    const d = useSong.getState().doc;
    if (!d || d.song.id !== songId || takes || d.sections.some((s) => s.lines.some((l) => l.text.trim()))) return;
    const line = d.sections[0]?.lines[0];
    if (line) useSong.getState().requestFocus(line.id, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songId]);

  // ---- the phone's back button closes the list first
  useEffect(() => {
    if (!behind || !visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (setBehind(false), true));
    return () => sub.remove();
  }, [behind, visible]);

  const blank = !doc.sections.some((s) => s.lines.some((l) => l.text.trim()));
  const onText = useCallback((sectionId: string, text: string) => {
    const ok = useSong.getState().setSectionText(sectionId, text);
    if (!ok) toast('That line is locked. Hold it to unlock it.');
    return ok;
  }, []);
  const onCaret = useCallback((lineId: string, pos: number) => {
    caret.lineId = lineId;
    caret.pos = pos;
    if (useSong.getState().activeLineId !== lineId) useSong.getState().setActiveLine(lineId);
  }, []);
  const onWrite = useCallback((lineId: string, at: number) => useSong.getState().requestFocus(lineId, at), []);
  const add = (kind: SectionKind, label = '') => {
    const id = useSong.getState().addSection(kind);
    if (label) useSong.getState().updateSection(id, { label });
  };
  const under = (s: SectionWithLines, i: number) => {
    const bars = s.bars.map((b) => b.chords.map(chordLabel).join(' ')).join('  ·  ');
    if (!bars && !s.melody.length && !melodyOpen[s.id]) return null;
    return (
      <View>
        {(!!bars || s.melody.length > 0) && (
          <View style={styles.under}>
            {!!bars && (
              <Pressable onPress={() => onPick('music')} style={styles.underItem} accessibilityRole="button" accessibilityLabel={`Chords: ${bars}`} testID={`page-chords-${i}`}>
                <Text style={{ color: t.chord, fontSize: font.small + 2 }}>{bars}</Text>
              </Pressable>
            )}
            {s.melody.length > 0 && !melodyOpen[s.id] && (
              <Pressable onPress={() => openMelody(s.id)} style={styles.underItem} accessibilityRole="button" accessibilityLabel="Open the melody">
                <Text style={{ color: t.textFaint, fontSize: font.small + 2 }}>melody</Text>
              </Pressable>
            )}
          </View>
        )}
        {melodyOpen[s.id] && <MelodyRoll section={s} index={i} />}
      </View>
    );
  };

  const stopTyping = () => {
    Keyboard.dismiss();
    if (Platform.OS === 'web') (document.activeElement as HTMLElement | null)?.blur();
    useSong.setState({ focus: null });
  };
  // the keyboard put away with the phone's own button: that is "done" too.
  // (going from one part to another can close it for an instant, so wait a moment)
  const wasUp = useRef(false);
  useEffect(() => {
    if (kbTop !== null) {
      wasUp.current = true;
      return;
    }
    if (!wasUp.current) return;
    wasUp.current = false;
    const later = setTimeout(() => {
      TextInput.State.currentlyFocusedInput()?.blur();
      useSong.setState({ focus: null });
    }, 300);
    return () => clearTimeout(later);
  }, [kbTop]);

  const openBehind = () => {
    stopTyping();
    setBehind(true);
  };
  const pick = (id: BehindId) => {
    setBehind(false);
    onPick(id);
  };

  const left = recording
    ? { word: 'discard', press: cancelCapture, id: 'page-discard' }
    : typing
      ? { word: 'done', press: stopTyping, id: 'page-done' }
      : chordSheet
        ? { word: 'words', press: () => useSettings.getState().set({ chordSheet: false }), id: 'page-words' }
        : takes
          ? { word: 'takes', press: () => onPick('takes'), id: 'page-takes' }
          : null;
  const hint = failing ? 'Not saved yet. Still trying.' : phase === 'saving' ? 'Keeping it…' : recording ? clock(seconds) : '';

  return (
    <View style={{ flex: 1, display: visible ? 'flex' : 'none' }} testID="quiet-page">
      <View style={{ flex: 1, opacity: behind ? 0 : 1, paddingBottom: kbCover }} pointerEvents={behind ? 'none' : 'auto'} accessibilityElementsHidden={behind} importantForAccessibility={behind ? 'no-hide-descendants' : 'auto'}>
        <View ref={area} onLayout={measure} style={{ flex: 1 }}>
          <ScrollView
            ref={scroll}
            onScroll={(e) => (y.current = e.nativeEvent.contentOffset.y)}
            scrollEventThrottle={32}
            scrollEnabled={!dragging}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.page, { paddingTop: insets.top + space.lg }]}
            keyboardShouldPersistTaps={Platform.OS === 'web' ? 'always' : 'handled'}
            keyboardDismissMode="interactive"
            testID="page-scroll"
          >
            <View style={dragging ? { opacity: 0 } : null}>
              <Pressable
                onPress={async () => {
                  await flushSaves();
                  router.dismissTo(`/world/${currentWorldId()}`);
                }}
                style={styles.world}
                accessibilityRole="button"
                accessibilityLabel={`Back to ${world || 'the world'}`}
                testID="page-world"
              >
                <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>‹ {world}</Text>
              </Pressable>
              <Pressable fixed onPress={openBehind} style={styles.title} accessibilityRole="button" accessibilityLabel={`${doc.song.title || 'Untitled'}. Everything else in this song.`} testID="page-title">
                <Text style={[displayText(t, 26), { fontFamily: FONT_FAMILIES.display.bold, color: doc.song.title ? t.text : t.textFaint }]}>{doc.song.title || 'Untitled'}</Text>
              </Pressable>
              {live !== 'off' && (
                <Pressable onPress={() => onPick('comments')} style={styles.world} accessibilityRole="button" testID="page-live">
                  <Text style={{ color: t.textDim, fontSize: font.small }}>
                    {live === 'live' ? `${peers ? `${peers} here with you` : 'shared'}` : 'offline, kept here'}
                    {comments ? `  ·  ${comments} ${comments === 1 ? 'comment' : 'comments'}` : ''}
                  </Text>
                </Pressable>
              )}
            </View>
            {chordSheet ? (
              <ChordSheetView doc={doc} names={names} label={chordLabel} />
            ) : (
              <>
                <LyricPage
                  sections={doc.sections}
                  names={names}
                  type={type}
                  focus={focus}
                  under={under}
                  chordLabel={chordLabel}
                  placeholder={blank ? 'Write, or sing first' : undefined}
                  room={() => frame.current}
                  onText={onText}
                  onCaret={onCaret}
                  onWrite={onWrite}
                  onEditing={setEditing}
                  onName={onName}
                  onLine={onLine}
                  onExpand={(id) => useSong.getState().updateSection(id, { collapsed: false })}
                  onMove={(a, b) => useSong.getState().moveSection(a, b)}
                  onDragging={setDragging}
                />
                <View style={[styles.add, dragging && { opacity: 0 }]}>
                  {(
                    [
                      ['verse', () => add('verse')],
                      ['refrain', () => add('chorus', 'Refrain')],
                      ['bridge', () => add('bridge')],
                      ['other', onOther],
                    ] as const
                  ).map(([word, press]) => (
                    <Pressable key={word} onPress={press} style={styles.addItem} accessibilityRole="button" accessibilityLabel={word === 'other' ? 'Add another kind of part' : `Add a ${word}`} testID={`page-add-${word}`}>
                      <Text style={{ color: t.textFaint, fontSize: 16, fontFamily: QUIET_ITALIC }}>+ {word}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
          </ScrollView>
          {!t.page.photo && <View pointerEvents="none" style={[styles.fade, { backgroundImage: `linear-gradient(${alpha(t.page.to, 0)}, ${alpha(t.page.to, 0.92)})` } as object]} />}
        </View>

        {!typing && (
          <Text style={[styles.hint, { color: failing ? t.warn : t.textDim }]} accessibilityLiveRegion="polite" testID="page-hint">
            {hint}
          </Text>
        )}
        <View style={[styles.bar, { height: barH, paddingBottom: typing ? 0 : insets.bottom }]} onLayout={(e) => setBarW(e.nativeEvent.layout.width)}>
          {left ? <Word {...left} /> : <View />}
          {typing ? (
            <Text style={[styles.beside, { color: failing ? t.warn : t.textDim }]} testID="page-hint">
              {hint}
            </Text>
          ) : (
            !recording && <Word word="more" press={openBehind} id="page-more" end />
          )}
          <RecordSun
            recording={recording}
            busy={phase === 'starting' || phase === 'saving'}
            small={typing}
            width={barW}
            height={typing ? BAR_TYPING : BAR}
            onPress={() => (recording ? stopCapture() : onRecord())}
            onLongPress={() => !recording && startCapture({ songId: null, label: 'Idea' })}
          />
        </View>
      </View>
      {behind && <Behind title={doc.song.title} onTitle={(v) => useSong.getState().setTitle(v)} onPick={pick} onClose={() => setBehind(false)} />}
    </View>
  );
}

function Word({ word, press, id, end }: { word: string; press: () => void; id: string; end?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={press} style={[styles.word, end && { alignItems: 'flex-end' }]} accessibilityRole="button" testID={id}>
      <Text style={{ color: t.textDim, fontSize: font.body }}>{word}</Text>
    </Pressable>
  );
}

function useWorldName(): string {
  const id = useWorldId();
  const [name, setName] = useState('');
  useEffect(() => {
    let on = true;
    void getDb()
      .then((db) => getWorld(db, id))
      .then((w) => on && setName(w?.name ?? ''));
    return () => {
      on = false;
    };
  }, [id]);
  return name;
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.xl, paddingBottom: 72, maxWidth: 760, width: '100%', alignSelf: 'center' },
  world: { minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: space.xl },
  title: { minHeight: TAP, justifyContent: 'center', marginBottom: space.md },
  under: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, marginTop: -8 },
  underItem: { minHeight: 36, justifyContent: 'center' },
  add: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg },
  addItem: { minHeight: TAP, justifyContent: 'center', paddingRight: 4 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 40 },
  hint: { textAlign: 'center', fontSize: 15, lineHeight: 22, minHeight: 22, fontVariant: ['tabular-nums'] },
  bar: { paddingHorizontal: space.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', maxWidth: 760, width: '100%', alignSelf: 'center' },
  beside: { flex: 1, fontSize: 15, marginRight: 72, marginLeft: space.md, fontVariant: ['tabular-nums'] },
  word: { minWidth: 72, minHeight: TAP, justifyContent: 'center' },
});
