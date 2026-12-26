/**
 * The open song on the quiet page: its words, the record button, and at most
 * two words beside it. Everything else is behind the title.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Keyboard, Platform, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type HostInstance, type ScrollViewInstance } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SectionKind, SectionWithLines, SongDoc } from '../../core/model';
import { getDb } from '../../db/client';
import { getWorld } from '../../db/worlds';
import { findLine, flushSaves, useSong } from '../../store/song';
import { useSettings } from '../../store/settings';
import { currentWorldId, useWorldId } from '../../store/world';
import { useCollab } from '../../collab/collab';
import { toast } from '../../ui/Dialogs';
import { FONT_FAMILIES, QUIET_ITALIC } from '../../ui/fontFamilies';
import { easeOut, glide, NATIVE, Pressable, Rise, still, useValue } from '../../ui/motion';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';
import { setStage } from '../../store/stage';
import { cancelCapture, startCapture, stopCapture, useCapturePhase, useCaptureSeconds, useCaptureTarget, useOwnCaptureControls } from '../capture/capture';
import { ChordSheetView } from '../chords/ChordSheetView';
import { caret } from '../editor/LyricLine';
import { scrollBus } from '../editor/scrollBus';
import { MelodyRoll, openMelody, useMelodyUI } from '../melody/MelodyRoll';
import { deckAt, loopLine, markDeck, playAll, stopDeck, useDeck, useTakeLevels } from './deck';
import { held } from './held';
import { lineMenu } from './lineMenu';
import { LivePhrases, LiveStrip, TAPE_COLUMN, TapeStrip } from './TapeStrip';
import { enterAt, runsOf, tapeOf, type Clips } from '../../core/page/tape';
import { answer, askedAt, type Asked } from '../../core/page/ask';
import { MixPrompt, MixStep } from '../mix/MixStep';
import { ASK_STRIP, AskStrip } from './AskStrip';
import { Behind, type BehindId } from './Behind';
import { LyricPage, type PageType } from './LyricPage';
import { RecordSun } from './RecordSun';

const BAR = 136;
const BAR_TYPING = 72;
/** what you asked for stays this long, then leaves */
const ASK_MS = 20000;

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
  onName: (sectionId: string) => void;
  onLine: (lineId: string) => void;
  /** look a word up */
  onLookup: (word: string, lineId: string) => void;
  /** ask the coach about this line */
  onCoach: (lineId: string) => void;
  onPick: (id: BehindId) => void;
  onOther: () => void;
}

export function SongPageView({ doc, names, visible, kbTop, kbCover, takes, chordLabel, onName, onLine, onLookup, onCoach, onPick, onOther }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const words = usePageType();
  const recordings = useSong((s) => s.recordings);
  const clips = useSong((s) => s.clips);
  const target = useCaptureTarget();
  const mode = useDeck((s) => s.mode);
  // the same object until the tape really changes, so typing redraws only the part being written
  const lastTape = useRef<Clips>({});
  const tape = useMemo(() => {
    const next = tapeOf(doc, recordings, clips);
    if (JSON.stringify(next) !== JSON.stringify(lastTape.current)) lastTape.current = next;
    return lastTape.current;
  }, [doc, recordings, clips]);
  const onTape = useMemo(() => recordings.filter((r) => Object.values(tape).some((c) => c.recordingId === r.id)), [recordings, tape]);
  useTakeLevels(onTape);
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
  // the tape column is there when there is tape, and folds away when there is none
  const singingOnto = recording && target?.songId === doc.song.id ? target.lineId : null;
  const column = onTape.length || recording ? TAPE_COLUMN : 0;
  const type = useMemo(() => (column ? { ...words, lineHeight: Math.max(38, words.lineHeight) } : words), [words, column]);
  const barH = typing ? BAR_TYPING : BAR + insets.bottom;

  // ---- asking: counts, rhymes and echoes come up softly, then leave
  const [asked, setAsked] = useState<Asked | null>(null);
  const askFade = useValue(0);
  const reply = useMemo(() => (asked ? answer(doc.sections, asked) : null), [asked, doc.sections]);
  const fadeAsk = useCallback(
    (to: number, then?: () => void) => {
      if (still()) return (askFade.setValue(to), then?.());
      Animated.timing(askFade, { toValue: to, duration: to ? 350 : 700, easing: easeOut, useNativeDriver: NATIVE }).start(({ finished }) => finished && then?.());
    },
    [askFade]
  );
  const enough = useCallback(() => fadeAsk(0, () => setAsked(null)), [fadeAsk]);
  useEffect(() => {
    if (!asked) return;
    fadeAsk(1);
    const id = setTimeout(enough, ASK_MS);
    return () => clearTimeout(id);
  }, [asked, enough, fadeAsk]);
  const askLine = useCallback((lineId: string, at = -1) => {
    const got = askedAt(useSong.getState().doc!.sections, lineId, at);
    if (got) setAsked(got);
  }, []);
  /** about the word you are on; the caret stays put, and in sight */
  const ask = () => {
    if (asked) return enough();
    if (!caret.lineId) return;
    askLine(caret.lineId, caret.pos);
    useSong.getState().requestFocus(caret.lineId, caret.pos);
  };

  // ---- the world comes in with you, steps back while you write, and nears while you sing
  const [arriving, setArriving] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setArriving(false), 450);
    return () => (clearTimeout(id), setStage('arrive'));
  }, []);
  useEffect(() => setStage(!visible ? 'away' : arriving ? 'arrive' : recording ? 'sing' : typing ? 'write' : 'rest'), [visible, arriving, recording, typing]);
  const glow = useValue(still() ? 0 : 1);
  useEffect(() => glide(glow, 0, 1600, NATIVE, 700), [glow]);
  const shown = useValue(1);
  useEffect(() => glide(shown, behind ? 0 : 1, behind ? 160 : 320), [shown, behind]);
  // when the tape column opens or folds, the words slide over instead of jumping
  const slide = useValue(0);
  const wide = useRef(column);
  useLayoutEffect(() => {
    if (wide.current !== column && !still()) slide.setValue(wide.current - column);
    wide.current = column;
    glide(slide, 0, 420);
  }, [column, slide]);

  // ---- scrolling, and keeping the caret in view
  const scroll = useRef<ScrollViewInstance>(null);
  const area = useRef<HostInstance>(null);
  const y = useRef(0);
  const frame = useRef({ top: 0, bottom: winH });
  const measure = () => area.current?.measureInWindow((_x, top, _w, h) => (frame.current = { top, bottom: top + h }));
  useEffect(() => {
    if (!visible) return;
    scrollBus.by = (dy) => scroll.current?.scrollTo({ y: Math.max(0, y.current + dy), animated: true });
    scrollBus.visibleBottom = () => (kbTop ?? winH) - (kbTop === null ? BAR : BAR_TYPING) - (asked ? ASK_STRIP : 0);
  }, [visible, kbTop, winH, asked]);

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
  const tapeNow = useRef(tape);
  tapeNow.current = tape;
  const loop = useCallback((lineId: string) => {
    const c = tapeNow.current[lineId];
    const rec = c && useSong.getState().recordings.find((r) => r.id === c.recordingId);
    if (rec) loopLine(lineId, c, rec);
  }, []);
  const onStrip = useCallback(
    (lineId: string) => {
      const d = useDeck.getState();
      if (d.mode === 'loop' && d.lineId === lineId) stopDeck();
      else loop(lineId);
    },
    [loop]
  );
  const beside = useCallback(
    (lineId: string, height: number) => {
      if (lineId === singingOnto) return <LiveStrip height={height} />;
      const c = tape[lineId];
      const rec = c && onTape.find((r) => r.id === c.recordingId);
      return rec ? <TapeStrip lineId={lineId} clip={c} durationMs={rec.durationMs} height={height} label="this line" onPress={onStrip} /> : null;
    },
    [tape, onTape, singingOnto, onStrip]
  );
  const wordless = useCallback((lineId: string) => !!tape[lineId], [tape]);
  useEffect(() => stopDeck, [songId]);
  useEffect(() => {
    if (!visible || phase !== 'idle') stopDeck();
  }, [visible, phase]);

  // ---- a line swiped away can come back for a few seconds
  const [undo, setUndo] = useState<{ run: () => void; words: boolean } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const id = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(id);
  }, [undo]);
  const cut = useCallback((lineId: string) => {
    const line = findLine(useSong.getState().doc!, lineId)?.line;
    const run = useSong.getState().cutLine(lineId);
    if (!run) {
      toast('That line is locked. Hold it to unlock it.');
      return false;
    }
    if (useDeck.getState().lineId === lineId) stopDeck();
    setUndo({ run, words: !!line?.text.trim() });
    return true;
  }, []);

  const go = useRef({ wordings: onLine, ask: askLine, coach: onCoach, cut });
  go.current = { wordings: onLine, ask: askLine, coach: onCoach, cut };
  // a menu can close the keyboard, so where you were writing is noted before it opens
  const wrote = useRef({ on: false, until: 0, done: false });
  const onEditing = useCallback((sectionId: string | null) => {
    const { done } = wrote.current;
    wrote.current = { on: sectionId !== null, until: done ? 0 : Date.now() + 1200, done: done && sectionId === null };
    setEditing(sectionId);
  }, []);
  const note = () => (held.at = caret.lineId && (wrote.current.on || Date.now() < wrote.current.until) ? { lineId: caret.lineId, pos: caret.pos } : null);
  const onHold = useCallback((lineId: string) => {
    note();
    void lineMenu(lineId, go.current);
  }, []);

  /** onto the line you were last on; with none, a new part at the end */
  const sing = () => {
    stopDeck();
    const st = useSong.getState();
    const at = st.activeLineId ? findLine(doc, st.activeLineId) : blank && doc.sections.length === 1 ? findLine(doc, doc.sections[0].lines[0].id) : null;
    startCapture(
      at
        ? { songId, sectionId: at.section.id, lineId: at.line.id, label: at.line.text.trim() ? `${names[at.s]}, line ${at.l + 1},` : names[at.s], lay: true }
        : { songId, label: doc.song.title.trim() || 'Song', lay: true }
    );
  };
  const listen = () => {
    const order = doc.sections.flatMap((s) => s.lines.map((l) => l.id));
    playAll(runsOf(order, tape), recordings);
  };
  const newLine = () => {
    const at = deckAt();
    const from = useDeck.getState().lineId;
    const to = at !== null && from ? useSong.getState().splitTape(from, at) : null;
    if (to) markDeck(at!, to);
  };

  const onText = useCallback((sectionId: string, text: string) => {
    // Enter on a sung line goes on to the next sung line that has no words yet
    const lines = useSong.getState().doc?.sections.find((s) => s.id === sectionId)?.lines ?? [];
    const i = enterAt(lines.map((l) => l.text), text, lines.findIndex((l) => l.id === caret.lineId));
    const next = lines[i + 1];
    if (i >= 0 && next && !next.text && tapeNow.current[lines[i].id] && tapeNow.current[next.id]) {
      useSong.getState().requestFocus(next.id, 0);
      loop(next.id);
      return false;
    }
    const ok = useSong.getState().setSectionText(sectionId, text);
    if (!ok) toast('That line is locked. Hold it to unlock it.');
    return ok;
  }, [loop]);
  const onCaret = useCallback((lineId: string, pos: number) => {
    caret.lineId = lineId;
    caret.pos = pos;
    if (useSong.getState().activeLineId !== lineId) useSong.getState().setActiveLine(lineId);
    // the loop follows the caret to the next stretch of tape
    const d = useDeck.getState();
    if (d.mode === 'loop' && d.lineId !== lineId && tapeNow.current[lineId]) loop(lineId);
  }, [loop]);
  const onWrite = useCallback((lineId: string, at: number) => {
    useSong.getState().requestFocus(lineId, at);
    // sung, but no words yet: hear it go round while you find them
    const line = findLine(useSong.getState().doc!, lineId)?.line;
    if (line && !line.text && tapeNow.current[lineId] && useDeck.getState().mode !== 'all') loop(lineId);
  }, [loop]);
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
    // you said so yourself: nothing to come back to
    wrote.current = { on: false, until: 0, done: true };
    if (useDeck.getState().mode === 'loop') stopDeck();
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
    : undo
      ? { word: 'undo', press: () => (undo.run(), setUndo(null)), id: 'page-undo' }
    : typing
      ? { word: 'done', press: stopTyping, id: 'page-done' }
      : chordSheet
        ? { word: 'words', press: () => useSettings.getState().set({ chordSheet: false }), id: 'page-words' }
        : mode
          ? { word: 'stop', press: stopDeck, id: 'page-stop' }
          : onTape.length
            ? { word: 'listen', press: listen, id: 'page-listen' }
        : takes
          ? { word: 'takes', press: () => onPick('takes'), id: 'page-takes' }
          : null;
  const ontoText = singingOnto ? (findLine(doc, singingOnto)?.line.text.trim() ?? '') : '';
  const onto = ontoText ? `Onto “${ontoText.length > 24 ? ontoText.slice(0, 22).trimEnd() + '…' : ontoText}”` : 'Sing. Words can wait.';
  const hint = failing ? 'Not saved yet. Still trying.' : phase === 'saving' ? 'Keeping it…' : recording ? clock(seconds) + (typing ? '' : `   ${onto}`) : undo ? (undo.words ? 'Kept in scraps.' : 'Its take is still in Takes.') : mode === 'all' ? 'Tap “new line” whenever a line ends.' : mode === 'loop' ? 'This bit repeats.' : '';

  return (
    <View style={{ flex: 1, display: visible ? 'flex' : 'none' }} testID="quiet-page">
      <Animated.View style={{ flex: 1, opacity: shown, paddingBottom: kbCover }} pointerEvents={behind ? 'none' : 'auto'} accessibilityElementsHidden={behind} importantForAccessibility={behind ? 'no-hide-descendants' : 'auto'}>
        <View ref={area} onLayout={measure} style={[{ flex: 1 }, SOFT_END]}>
          <ScrollView
            ref={scroll}
            onScroll={(e) => (y.current = e.nativeEvent.contentOffset.y)}
            scrollEventThrottle={32}
            scrollEnabled={!dragging}
            showsVerticalScrollIndicator={false}
            // Android fades the words themselves at the edge, so the world shows through
            fadingEdgeLength={{ start: 0, end: 36 }}
            contentContainerStyle={[styles.page, column > 0 && { paddingLeft: space.lg }, { paddingTop: insets.top + space.lg }]}
            keyboardShouldPersistTaps={Platform.OS === 'web' ? 'always' : 'handled'}
            keyboardDismissMode="interactive"
            testID="page-scroll"
          >
            <View style={[{ paddingLeft: column && !chordSheet ? column : 0 }, dragging && { opacity: 0 }]}>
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
                {/* its name is lit as you come in */}
                <Animated.Text style={[styles.lit, { color: t.accent, opacity: glow }]} aria-hidden accessibilityElementsHidden importantForAccessibility="no">
                  ‹ {world}
                </Animated.Text>
              </Pressable>
              <Pressable fixed onPress={openBehind} style={styles.title} accessibilityRole="button" accessibilityLabel={`${doc.song.title || 'Untitled'}. Everything else in this song.`} testID="page-title">
                <Text style={[displayText(t, 26), { fontFamily: FONT_FAMILIES.display.bold, color: doc.song.title ? t.text : t.textFaint }]}>{doc.song.title || 'Untitled'}</Text>
              </Pressable>
              <MixPrompt songId={songId} />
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
              <Animated.View style={{ transform: [{ translateX: slide }] }}>
                <LyricPage
                  sections={doc.sections}
                  names={names}
                  type={type}
                  focus={focus}
                  under={under}
                  chordLabel={chordLabel}
                  placeholder={blank ? 'Write, or sing first' : undefined}
                  room={() => frame.current}
                  column={column}
                  asked={reply && { answer: reply, fade: askFade }}
                  beside={beside}
                  wordless={wordless}
                  onCut={cut}
                  onText={onText}
                  onCaret={onCaret}
                  onWrite={onWrite}
                  onEditing={onEditing}
                  onName={(id) => (note(), onName(id))}
                  onLine={onHold}
                  onExpand={(id) => useSong.getState().updateSection(id, { collapsed: false })}
                  onMove={(a, b) => useSong.getState().moveSection(a, b)}
                  onDragging={setDragging}
                />
                {recording && target?.songId === songId && !singingOnto && (
                  <View style={{ marginBottom: space.xl }}>
                    <Text style={{ color: t.textDim, fontFamily: QUIET_ITALIC, fontSize: 16, lineHeight: 40, marginLeft: column }}>just sung</Text>
                    <LivePhrases row={type.lineHeight} />
                  </View>
                )}
                <View style={[styles.add, { paddingLeft: column }, dragging && { opacity: 0 }]}>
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
              </Animated.View>
            )}
          </ScrollView>
        </View>

        {!typing && !recording && phase === 'idle' && <MixStep doc={doc} />}
        {asked && !chordSheet && <AskStrip asked={asked} echoes={!!reply?.echoes} fade={askFade} onMore={() => onLookup(asked.word, asked.lineId)} />}
        {!typing && (
          <Text style={[styles.hint, { color: failing ? t.warn : t.textDim }]} accessibilityLiveRegion="polite" testID="page-hint">
            {hint}
          </Text>
        )}
        <View style={[styles.bar, { height: barH, paddingBottom: typing ? 0 : insets.bottom }]} onLayout={(e) => setBarW(e.nativeEvent.layout.width)}>
          {left ? <Word key={left.id} {...left} /> : <View />}
          {typing && !recording && !blank && <Word word={asked ? 'enough' : 'ask'} press={ask} id="page-ask" keep />}
          {typing ? (
            <Text style={[styles.beside, { color: failing ? t.warn : t.textDim }]} testID="page-hint">
              {hint}
            </Text>
          ) : (
            !recording && (mode === 'all' ? <Word word="new line" press={newLine} id="page-new-line" end /> : <Word word="more" press={openBehind} id="page-more" end />)
          )}
          <RecordSun
            recording={recording}
            busy={phase === 'starting' || phase === 'saving'}
            small={typing}
            width={barW}
            height={typing ? BAR_TYPING : BAR}
            onPress={() => (recording ? stopCapture() : sing())}
            onLongPress={() => !recording && startCapture({ songId: null, label: 'Idea' })}
          />
        </View>
      </Animated.View>
      {behind && <Behind title={doc.song.title} onTitle={(v) => useSong.getState().setTitle(v)} onPick={pick} onClose={() => setBehind(false)} />}
    </View>
  );
}

function Word({ word, press, id, end, keep }: { word: string; press: () => void; id: string; end?: boolean; /** leave the caret where it is */ keep?: boolean }) {
  const t = useTheme();
  return (
    <Rise from={0}>
    <Pressable onPress={press} {...(keep ? ({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object) : null)} style={[styles.word, end && { alignItems: 'flex-end' }]} accessibilityRole="button" testID={id}>
      <Text style={{ color: t.textDim, fontSize: font.body }}>{word}</Text>
    </Pressable>
    </Rise>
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

/** the same soft edge in a browser */
const SOFT_END = Platform.OS === 'web' ? ({ maskImage: 'linear-gradient(#000 calc(100% - 36px), transparent)' } as object) : null;

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.xl, paddingBottom: 72, maxWidth: 760, width: '100%', alignSelf: 'center' },
  world: { minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: space.xl },
  title: { minHeight: TAP, justifyContent: 'center', marginBottom: space.md },
  under: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, marginTop: -8 },
  underItem: { minHeight: 36, justifyContent: 'center' },
  add: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg },
  addItem: { minHeight: TAP, justifyContent: 'center', paddingRight: 4 },
  lit: { position: 'absolute', left: 0, fontSize: font.small + 1 },
  hint: { textAlign: 'center', fontSize: 15, lineHeight: 22, minHeight: 22, fontVariant: ['tabular-nums'] },
  bar: { paddingHorizontal: space.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', maxWidth: 760, width: '100%', alignSelf: 'center' },
  beside: { flex: 1, fontSize: 15, marginRight: 72, marginLeft: space.md, fontVariant: ['tabular-nums'] },
  word: { minWidth: 72, minHeight: TAP, justifyContent: 'center' },
});
