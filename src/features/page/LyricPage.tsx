/**
 * The words of a song on a quiet page. It is given sections and tells you what
 * the writer did; it knows nothing about the open song, so two can stand side
 * by side (one of them read-only).
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Keyboard, PanResponder, Platform, StyleSheet, Text, TextInput, View, type HostInstance, type TextInputInstance } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { Line, SectionWithLines } from '../../core/model';
import { caretFromTap, dragList, lineAt, offsetOf, quietName, slotAt, type TextRow } from '../../core/page/place';
import { spansOf, type Answer, type Glow } from '../../core/page/ask';
import { repeatsOf } from '../../core/song/repeats';
import { NO_SELECT } from '../../ui/DraggableList';
import { QUIET_ITALIC } from '../../ui/fontFamilies';
import { Icon } from '../../ui/kit';
import { easeOut, glide, Pressable, Rise, still, useValue } from '../../ui/motion';
import { mix } from '../../ui/color';
import { font, space, TAP, useTheme, type Theme } from '../../ui/theme';
import { piecesOf } from '../chords/ChordSheetView';
import { scrollBus } from '../editor/scrollBus';

export interface PageType {
  fontFamily?: string;
  fontSize: number;
  lineHeight: number;
}

export interface LyricPageProps {
  sections: SectionWithLines[];
  /** display names, one per section */
  names: string[];
  type: PageType;
  /** where the caret should go; a new nonce asks again */
  focus?: { lineId: string; caret: number; nonce: number } | null;
  /** a line under a section's name (its chords, say) */
  under?: (section: SectionWithLines, index: number) => ReactNode;
  chordLabel?: (chord: string) => string;
  /** shown on an empty first line */
  placeholder?: string;
  /** the space a dragged list may use, in window coordinates */
  room?: () => { top: number; bottom: number };
  readOnly?: boolean;
  /** something was asked: line lengths, and which letters light up, fading with `fade` */
  asked?: { answer: Answer; fade: Animated.Value } | null;
  /** room kept left of the words, and what stands in it beside a line that is `height` tall */
  column?: number;
  beside?: (lineId: string, height: number) => ReactNode;
  /** this line was sung but has no words yet */
  wordless?: (lineId: string) => boolean;
  /** a line was swiped away; return false to keep it */
  onCut?: (lineId: string) => boolean;
  /** return false to refuse the change (a locked line) */
  onText?: (sectionId: string, text: string) => boolean;
  onCaret?: (lineId: string, pos: number) => void;
  onWrite?: (lineId: string, caret: number) => void;
  /** the section being written in, or null */
  onEditing?: (sectionId: string | null) => void;
  onName?: (sectionId: string) => void;
  onLine?: (lineId: string) => void;
  onExpand?: (sectionId: string) => void;
  onMove?: (from: number, to: number) => void;
  onDragging?: (on: boolean) => void;
}

export function LyricPage(p: LyricPageProps) {
  const indent = p.column ? { paddingLeft: p.column } : null;
  const [editing, setEditing] = useState<string | null>(null);
  const told = useRef(p.onEditing);
  told.current = p.onEditing;
  useEffect(() => told.current?.(editing), [editing]);

  const nonce = p.focus?.nonce;
  useEffect(() => {
    const at = p.focus && p.sections.find((s) => s.lines.some((l) => l.id === p.focus!.lineId));
    if (at && !p.readOnly) setEditing(at.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);
  const done = useCallback((id: string) => setEditing((now) => (now === id ? null : now)), []);

  const [held, setHeld] = useState<Held | null>(null);
  const hold = (index: number, y: number) => {
    Keyboard.dismiss();
    setHeld({ index, y });
    p.onDragging?.(true);
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };
  const move = useRef<(y: number) => void>(() => {});
  const drop = useRef<() => number | null>(() => null);
  const release = (index: number, keep: boolean) => {
    const to = drop.current();
    setHeld(null);
    p.onDragging?.(false);
    if (keep && to !== null && to !== index) p.onMove?.(index, to);
  };

  return (
    <View>
      <View style={held ? { opacity: 0 } : null}>
        {p.sections.map((s, i) => (
          <Rise key={s.id} i={i} from={8} slow style={styles.section} testID={`page-section-${i}`}>
            <Soften on={editing !== null && editing !== s.id}>
            <SectionName
              indent={p.column ?? 0}
              section={s}
              name={quietName(p.names[i], s.label)}
              index={i}
              fixed={!!p.readOnly}
              canDrag={!!p.onMove && p.sections.length > 1}
              onTap={() => p.onName?.(s.id)}
              onHold={(y) => hold(i, y)}
              onDrag={(y) => move.current(y)}
              onRelease={(keep) => release(i, keep)}
            />
            {!s.collapsed && p.under && <View style={indent}>{p.under(s, i)}</View>}
            {s.collapsed && editing !== s.id ? (
              <View style={indent}>
                <Folded section={s} type={p.type} onPress={() => p.onExpand?.(s.id)} index={i} />
              </View>
            ) : editing === s.id ? (
              <SectionBox section={s} index={i} {...p} onDone={done} />
            ) : (
              s.lines.map((l, k) => (
                <PageLine
                  key={l.id}
                  line={l}
                  type={p.type}
                  placeholder={i === 0 && k === 0 && s.lines.length === 1 ? p.placeholder : undefined}
                  chordLabel={p.chordLabel}
                  column={p.column ?? 0}
                  beside={p.beside}
                  wordless={p.wordless?.(l.id) ?? false}
                  count={p.asked?.answer.counts[l.id]}
                  glows={p.asked?.answer.glows[l.id]}
                  fade={p.asked?.fade}
                  onCut={p.readOnly ? undefined : p.onCut}
                  onWrite={p.readOnly ? undefined : p.onWrite}
                  onLine={p.onLine}
                  testID={`page-line-${i}-${k}`}
                />
              ))
            )}
            </Soften>
          </Rise>
        ))}
      </View>
      {held && <DragList {...p} held={held} move={move} drop={drop} />}
    </View>
  );
}

/** The parts you are not writing in step back a little, softly. */
function Soften({ on, children }: { on: boolean; children: ReactNode }) {
  const v = useValue(1);
  useEffect(() => glide(v, on ? 0.72 : 1, 420), [v, on]);
  return <Animated.View style={{ opacity: v }}>{children}</Animated.View>;
}

// ------------------------------------------------------------------ a line at rest

interface LineProps {
  line: Line;
  type: PageType;
  placeholder?: string;
  chordLabel?: (c: string) => string;
  onWrite?: (lineId: string, caret: number) => void;
  onLine?: (lineId: string) => void;
  column: number;
  beside?: (lineId: string, height: number) => ReactNode;
  wordless: boolean;
  onCut?: (lineId: string) => boolean;
  count?: number;
  glows?: Glow[];
  fade?: Animated.Value;
  testID: string;
}

const PageLine = memo(function PageLine({ line, type, placeholder, chordLabel, onWrite, onLine, column, beside, wordless, onCut, count, glows, fade, testID }: LineProps) {
  const [tall, setTall] = useState(type.lineHeight);
  const away = useSwipeAway(onCut && (line.text.trim() || wordless) ? () => onCut(line.id) : null, !line.locked);
  const t = useTheme();
  const text = useRef<HostInstance>(null);
  const rows = useRef<TextRow[]>([]);
  const pieces = useMemo(() => (line.chords.length ? piecesOf(line) : []), [line]);
  const starts = useMemo(() => {
    let at = 0;
    return pieces.map((x) => (at += x.text.length) - x.text.length);
  }, [pieces]);
  const color = t.text;
  const press = (e: { nativeEvent: { pageX: number; pageY: number } }) => {
    if (!onWrite || Date.now() - away.last.current < 300) return; // the end of a drag is not a tap
    const { pageX, pageY } = e.nativeEvent;
    if (pieces.length || !line.text) return onWrite(line.id, -1);
    if (Platform.OS === 'web') return onWrite(line.id, webCaret(pageX, pageY));
    text.current?.measureInWindow((x, y) => onWrite(line.id, caretFromTap(rows.current, pageX - x, pageY - y, line.text.length)));
  };
  return (
    <Animated.View {...away.handlers} style={away.closing && { height: Animated.multiply(away.room, tall), overflow: 'hidden' }}>
      {away.on &&
        (['left', 'right'] as const).map((side) => (
          // in the space the line leaves behind
          <Animated.Text
            key={side}
            style={[styles.toScraps, { textAlign: side, color: t.textDim, lineHeight: type.lineHeight, opacity: away.x.interpolate({ inputRange: side === 'left' ? [70, 100] : [-100, -70], outputRange: side === 'left' ? [0, 1] : [1, 0], extrapolate: 'clamp' }) }]}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            to scraps
          </Animated.Text>
        ))}
      <Animated.View style={[styles.row, { transform: [{ translateX: away.x }], opacity: away.fade }]} onLayout={(e) => setTall(e.nativeEvent.layout.height)}>
        {column > 0 && <View style={{ width: column }}>{beside?.(line.id, tall)}</View>}
    <Pressable
      fixed
      onPress={press}
      onLongPress={onLine && (() => onLine(line.id))}
      delayLongPress={380}
      style={[styles.line, { flex: 1 }]}
      accessibilityRole={onWrite ? 'button' : 'text'}
      accessibilityLabel={line.text || placeholder || (wordless ? 'Sung, no words yet' : 'Empty line')}
      accessibilityHint={onWrite ? 'Tap to write here. Hold for more.' : undefined}
      testID={testID}
    >
      {pieces.length ? (
        <View style={styles.pieces}>
          {pieces.map((x, i) => (
            <View key={i}>
              {!!x.chord && <Text style={{ color: t.chord, fontSize: type.fontSize * 0.66, lineHeight: type.fontSize, paddingRight: 3 }}>{chordLabel?.(x.chord) ?? x.chord}</Text>}
              <View>
                <Text style={[type, { color }]}>{x.text}</Text>
                {glows && fade && <Lit text={x.text} glows={within(glows, starts[i], x.text.length)} type={type} fade={fade} />}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text
          ref={text}
          style={[type, styles.words, { color: line.text ? color : t.textFaint }, !line.text && wordless && { fontFamily: QUIET_ITALIC }]}
          onTextLayout={(e) => (rows.current = e.nativeEvent.lines)}
        >
          {line.text || placeholder || (wordless ? NO_WORDS : ' ')}
        </Text>
      )}
      {!pieces.length && glows && fade && <Lit text={line.text} glows={glows} type={type} fade={fade} />}
      {!!count && fade && <Count n={count} fade={fade} type={type} />}
      {!fade && (line.locked || line.alts.length > 0) && (
        <View style={styles.marks}>
          {line.alts.length > 0 && (
            <Text style={{ color: t.textFaint, fontSize: font.small }} accessibilityLabel={`${line.alts.length} other wordings`}>
              +{line.alts.length}
            </Text>
          )}
          {line.locked && <Icon name="lock-closed" size={13} color={t.textFaint} />}
        </View>
      )}
    </Pressable>
      </Animated.View>
    </Animated.View>
  );
});

const NO_WORDS = 'no words yet';

/** A vowel echo is quieter than a rhyme, and underlined, so the two differ by more than colour. */
export const echoStyle = (t: Theme) => ({ color: mix(t.text, t.accent, 0.3), textDecorationLine: 'underline' as const });

/** The part of a line's glow that falls in one piece of it. */
const within = (glows: Glow[], at: number, n: number): Glow[] =>
  glows.map((g) => ({ ...g, from: Math.max(0, g.from - at), to: Math.min(n, g.to - at) })).filter((g) => g.to > g.from);

/** The same words again exactly on top, only the glowing letters visible, so the glow can come and go softly. */
function Lit({ text, glows, type, fade }: { text: string; glows: Glow[]; type: PageType; fade: Animated.Value }) {
  const t = useTheme();
  return (
    <Animated.View style={[styles.lit, { opacity: fade }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Text style={[type, styles.clear]} selectable={false}>
        {spansOf(text, glows).map((s, i) => (
          <Text key={i} style={s.kind === 'rhyme' ? { color: t.accent } : s.kind && echoStyle(t)}>
            {s.text}
          </Text>
        ))}
      </Text>
    </Animated.View>
  );
}

/** How many syllables, in the margin. */
function Count({ n, fade, type, top = 0 }: { n: number; fade: Animated.Value; type: PageType; top?: number }) {
  const t = useTheme();
  return (
    <Animated.Text style={[styles.count, { top, lineHeight: type.lineHeight, color: t.textDim, opacity: fade }]} pointerEvents="none" accessibilityLabel={`${n} syllables`} testID="page-count">
      {n}
    </Animated.Text>
  );
}

/** Drag a line sideways and let go: it slides off. A small drag slides back. */
function useSwipeAway(cut: (() => boolean) | null, free: boolean) {
  const room = useValue(1);
  const [closing, setClosing] = useState(false);
  const loose = useRef(free);
  loose.current = free;
  const x = useValue(0);
  const [on, setOn] = useState(false);
  const [fade] = useState(() => x.interpolate({ inputRange: [-260, -60, 60, 260], outputRange: [0.15, 1, 1, 0.15], extrapolate: 'clamp' }));
  const last = useRef(0);
  const now = useRef(cut);
  now.current = cut;
  const [pan] = useState(() => {
    const home = () => {
      if (still()) x.setValue(0);
      else Animated.timing(x, { toValue: 0, duration: 180, easing: easeOut, useNativeDriver: false }).start();
      setOn(false);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => !!now.current && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => setOn(true),
      onPanResponderMove: (_, g) => x.setValue(g.dx),
      onPanResponderTerminate: home,
      onPanResponderRelease: (_, g) => {
        last.current = Date.now();
        if (Math.abs(g.dx) < 90 && !(Math.abs(g.vx) > 0.7 && Math.abs(g.dx) > 40)) return home();
        const gone = () => {
          now.current?.();
          x.setValue(0); // the line may stay (locked, or the only one in its part)
          setOn(false);
          setClosing(false);
          room.setValue(1);
        };
        /** the lines below move up into its place */
        const close = () => {
          if (!loose.current) return gone();
          setClosing(true);
          Animated.timing(room, { toValue: 0, duration: 200, easing: easeOut, useNativeDriver: false }).start(gone);
        };
        if (still()) gone();
        else Animated.timing(x, { toValue: Math.sign(g.dx) * 420, duration: 160, easing: easeOut, useNativeDriver: false }).start(close);
      },
    });
  });
  return { x, fade, on, last, room, closing, handlers: cut || on ? pan.panHandlers : null };
}

/** On the web the browser knows which letter was clicked. */
function webCaret(x: number, y: number): number {
  const d = document as unknown as { caretPositionFromPoint?: (x: number, y: number) => { offset: number; offsetNode: Node } | null; caretRangeFromPoint?: (x: number, y: number) => { startOffset: number; startContainer: Node } | null };
  const at = d.caretPositionFromPoint?.(x - window.scrollX, y - window.scrollY);
  if (at) return at.offsetNode.nodeType === 3 ? at.offset : -1;
  const r = d.caretRangeFromPoint?.(x - window.scrollX, y - window.scrollY);
  return r && r.startContainer.nodeType === 3 ? r.startOffset : -1;
}

function Folded({ section, type, onPress, index }: { section: SectionWithLines; type: PageType; onPress: () => void; index: number }) {
  const t = useTheme();
  const first = section.lines.find((l) => l.text.trim())?.text ?? '';
  return (
    <Pressable fixed onPress={onPress} style={styles.line} accessibilityRole="button" accessibilityLabel={`Folded away: ${first || 'nothing written yet'}. Tap to open.`} testID={`page-folded-${index}`}>
      <Text numberOfLines={1} style={[type, styles.words, { color: t.textFaint }]}>
        {first ? `${first} …` : '…'}
      </Text>
    </Pressable>
  );
}

// ------------------------------------------------------------------ writing

/**
 * One text box for the whole section, so Enter, held Backspace, selection and
 * paste behave as anywhere else. A hidden copy of the lines measures where
 * each one sits, to keep the caret above the keyboard.
 */
function SectionBox({ section, index, type, focus, placeholder, column = 0, beside, wordless, asked, onText, onCaret, onDone }: LyricPageProps & { section: SectionWithLines; index: number; onDone: (id: string) => void }) {
  const t = useTheme();
  const ref = useRef<TextInputInstance>(null);
  const lines = section.lines;
  const value = useMemo(() => lines.map((l) => l.text).join('\n'), [lines]);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [, again] = useState(0);
  const sel = useRef(0);
  const [on, setOn] = useState(0);
  const total = lines.reduce((sum, l) => sum + (heights[l.id] ?? type.lineHeight), 0);

  const reveal = () => {
    const { i } = lineAt(lines, sel.current);
    const above = lines.slice(0, i).reduce((sum, l) => sum + (heights[l.id] ?? type.lineHeight), 0);
    const tall = heights[lines[i]?.id] ?? type.lineHeight;
    ref.current?.measureInWindow((_x, y) => {
      const limit = scrollBus.visibleBottom() - 12;
      if (y + above + tall > limit) scrollBus.by(y + above + tall - limit + type.lineHeight);
      else if (y + above < 90) scrollBus.by(y + above - 140);
    });
  };
  const revealNow = useRef(reveal);
  revealNow.current = reveal;

  useEffect(() => {
    if (!focus || !lines.some((l) => l.id === focus.lineId)) return;
    const off = offsetOf(lines, focus.lineId, focus.caret);
    sel.current = off;
    const node = ref.current as unknown as { focus: () => void; setSelection?: (a: number, b: number) => void; setSelectionRange?: (a: number, b: number) => void } | null;
    node?.focus();
    if (node?.setSelection) node.setSelection(off, off);
    else node?.setSelectionRange?.(off, off);
    const later = setTimeout(() => revealNow.current(), 60);
    return () => clearTimeout(later);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => setTimeout(() => revealNow.current(), 50));
    return () => sub.remove();
  }, []);

  let top = 0;
  const tops = lines.map((l) => {
    const y = top;
    top += heights[l.id] ?? type.lineHeight;
    return y;
  });

  return (
    <View style={{ paddingLeft: column }}>
      {column > 0 &&
        lines.map((l, i) => (
          <View key={l.id} style={{ position: 'absolute', left: 0, top: tops[i], width: column }}>
            {beside?.(l.id, heights[l.id] ?? type.lineHeight)}
          </View>
        ))}
      {lines.map((l, i) =>
        l.text || i === on || !wordless?.(l.id) ? null : (
          <Text key={l.id} pointerEvents="none" style={[type, styles.none, { left: column, top: tops[i], color: t.textFaint }]}>
            {NO_WORDS}
          </Text>
        )
      )}
      <View style={[styles.mirror, { left: column }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {lines.map((l) => (
          <Text
            key={l.id}
            style={type}
            onLayout={(e) => {
              const h = e.nativeEvent.layout.height;
              setHeights((now) => (Math.abs((now[l.id] ?? 0) - h) < 0.5 ? now : { ...now, [l.id]: h }));
            }}
          >
            {l.text || ' '}
          </Text>
        ))}
      </View>
      <TextInput
        ref={ref}
        testID={`page-input-${index}`}
        value={value}
        onChangeText={(v) => {
          if (onText?.(section.id, v) === false) again((n) => n + 1); // refused: put the words back
        }}
        onSelectionChange={(e) => {
          sel.current = e.nativeEvent.selection.start;
          const at = lineAt(lines, sel.current);
          setOn(at.i);
          if (lines[at.i]) onCaret?.(lines[at.i].id, at.pos);
          revealNow.current();
        }}
        onBlur={() => {
          // let the tap that took the caret away finish before the layout changes
          setTimeout(() => {
            if (!ref.current?.isFocused?.()) onDone(section.id);
          }, Platform.OS === 'web' ? 200 : 0);
        }}
        multiline
        scrollEnabled={false}
        autoFocus
        autoCapitalize="sentences"
        autoCorrect
        placeholder={index === 0 ? placeholder : undefined}
        placeholderTextColor={t.textFaint}
        selectionColor={t.accent}
        style={[type, styles.input, { color: t.text, height: total + 6, marginBottom: -6 }]}
        accessibilityLabel="Lyrics of this part"
      />
      {asked &&
        lines.map((l, i) => (
          <View key={l.id} style={[styles.over, { left: column, top: tops[i] }]} pointerEvents="none">
            {asked.answer.glows[l.id] && <Lit text={l.text} glows={asked.answer.glows[l.id]} type={type} fade={asked.fade} />}
            {!!asked.answer.counts[l.id] && <Count n={asked.answer.counts[l.id]} fade={asked.fade} type={type} />}
          </View>
        ))}
    </View>
  );
}

// ------------------------------------------------------------------ section names, and dragging them

const HOLD_MS = 260;

interface NameProps {
  indent: number;
  section: SectionWithLines;
  name: string;
  index: number;
  fixed: boolean;
  canDrag: boolean;
  onTap: () => void;
  onHold: (y: number) => void;
  onDrag: (y: number) => void;
  onRelease: (keep: boolean) => void;
}

function SectionName(p: NameProps) {
  const t = useTheme();
  const now = useRef(p);
  now.current = p;
  const [pan] = useState(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let holding = false;
    const stop = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const end = (keep: boolean) => {
      stop();
      if (holding) now.current.onRelease(keep);
      holding = false;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !now.current.fixed,
      // until it is held, the page may still take the touch and scroll
      onPanResponderTerminationRequest: () => !holding,
      onShouldBlockNativeResponder: () => false,
      onPanResponderGrant: (e) => {
        const y = e.nativeEvent.pageY;
        holding = false;
        stop();
        if (now.current.canDrag)
          timer = setTimeout(() => {
            timer = null;
            holding = true;
            now.current.onHold(y);
          }, HOLD_MS);
      },
      onPanResponderMove: (e, g) => {
        if (holding) now.current.onDrag(e.nativeEvent.pageY);
        else if (Math.abs(g.dx) + Math.abs(g.dy) > 8) stop();
      },
      onPanResponderRelease: (_, g) => {
        if (!holding && Math.abs(g.dx) + Math.abs(g.dy) < 8) now.current.onTap();
        end(true);
      },
      onPanResponderTerminate: () => end(false),
    });
  });
  const times = repeatsOf(p.section);
  return (
    <View
      {...pan.panHandlers}
      style={[styles.name, { marginLeft: p.indent }, p.fixed ? null : NO_SELECT]}
      accessible
      accessibilityRole={p.fixed ? 'header' : 'button'}
      accessibilityLabel={`${p.name}${times > 1 ? `, played ${times} times` : ''}`}
      accessibilityHint={p.fixed ? undefined : 'Tap for options. Hold and drag to move it.'}
      onAccessibilityTap={p.onTap}
      testID={`page-name-${p.index}`}
    >
      <Text style={[styles.nameText, { color: t.textDim }]} numberOfLines={1}>
        {p.name}
        {times > 1 ? `  ×${times}` : ''}
        {p.section.feeling ? <Text style={{ color: t.textFaint }}>{`   ${p.section.feeling}`}</Text> : null}
      </Text>
    </View>
  );
}

interface Held {
  index: number;
  /** where the finger was, in the window */
  y: number;
}

/** While a name is held, the song folds to one row per section, all in view. */
function DragList({ sections, names, room, held, move, drop }: LyricPageProps & { held: Held; move: React.RefObject<(y: number) => void>; drop: React.RefObject<() => number | null> }) {
  const t = useTheme();
  const box = useRef<HostInstance>(null);
  const [origin, setOrigin] = useState<number | null>(null);
  const [space_] = useState(() => room?.() ?? { top: 0, bottom: 640 });
  const [to, setTo] = useState(held.index);
  const [y] = useState(() => new Animated.Value(0));
  const { row, top } = dragList(sections.length, held.index, held.y - space_.top, space_.bottom - space_.top);

  useEffect(() => box.current?.measureInWindow((_x, wy) => setOrigin(wy)), []);
  useEffect(() => {
    let slot = held.index;
    let moved = false;
    y.setValue(held.y - space_.top - row / 2);
    move.current = (wy) => {
      if (!moved && Math.abs(wy - held.y) < 8) return;
      moved = true;
      y.setValue(wy - space_.top - row / 2);
      const next = slotAt(wy - space_.top, top, row, sections.length);
      if (next !== slot) {
        slot = next;
        setTo(next);
        if (Platform.OS !== 'web') void Haptics.selectionAsync();
      }
    };
    drop.current = () => slot;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View ref={box} style={[StyleSheet.absoluteFill, NO_SELECT]} pointerEvents="none" testID="page-drag">
      {origin !== null &&
        sections.map((s, i) => {
          const mine = i === held.index;
          const shift = mine ? 0 : held.index < to && i > held.index && i <= to ? -1 : held.index > to && i < held.index && i >= to ? 1 : 0;
          const first = s.lines.find((l) => l.text.trim())?.text ?? '';
          return (
            <Animated.View
              key={s.id}
              style={[styles.dragRow, { height: row, top: space_.top - origin, transform: [{ translateY: mine ? y : top + (i + shift) * row }], zIndex: mine ? 2 : 1 }]}
              testID={`page-drag-${i}`}
            >
              <Text style={[styles.nameText, { color: mine ? t.accent : t.textDim }]}>{quietName(names[i], s.label)}</Text>
              <Text numberOfLines={1} style={{ flex: 1, color: mine ? t.text : t.textFaint, fontSize: font.body }}>
                {first}
              </Text>
            </Animated.View>
          );
        })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: space.xl + 4 },
  name: { minHeight: TAP, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: space.xl, maxWidth: '100%' },
  nameText: { fontSize: 16, lineHeight: 22, fontFamily: QUIET_ITALIC },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  toScraps: { position: 'absolute', right: 0, left: 0, fontFamily: QUIET_ITALIC, fontSize: 16 },
  none: { position: 'absolute', fontFamily: QUIET_ITALIC },
  line: { flexDirection: 'row', alignItems: 'flex-start' },
  words: { flex: 1 },
  pieces: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  marks: { position: 'absolute', right: -18, top: 8, alignItems: 'center', gap: 2 },
  lit: { position: 'absolute', left: 0, right: 0, top: 0 },
  clear: { color: 'transparent', includeFontPadding: false },
  over: { position: 'absolute', right: 0 },
  count: { position: 'absolute', right: -17, width: 18, textAlign: 'right', fontSize: 13, fontVariant: ['tabular-nums'] },
  mirror: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  input: { padding: 0, margin: 0, textAlignVertical: 'top', includeFontPadding: false, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  dragRow: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: space.lg },
});
