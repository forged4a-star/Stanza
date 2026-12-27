/**
 * Watch the song being written: the lyrics rebuild themselves from the history
 * of your edits. Pauses are squeezed so a long session plays in under a minute.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import { buildTimeline, describeReplay, frameIndexAt, leadOf, lyricStateOf, namesOf, stretch, viewAtTime, type EditEvent } from '../../core/lyrics/replay';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { flushEditLog, forgetEditBase } from '../../store/editLog';
import { useSong } from '../../store/song';
import { BottomSheet } from '../../ui/BottomSheet';
import { alpha } from '../../ui/color';
import { choose, confirm, toast } from '../../ui/Dialogs';
import { Button, Chip, IconButton, Row, Slider } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { Range } from './Range';

const SPEEDS = [1, 2, 4, 8, 16, 32];
const fmt = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const day = (wall: number) => new Date(wall).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export function ReplaySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const doc = useSong((s) => s.doc);
  const [events, setEvents] = useState<EditEvent[] | null>(null);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(4);
  const clock = useRef(0);
  /** the stretch being highlighted, in replay time */
  const [part, setPart] = useState<{ a: number; b: number } | null>(null);
  const seek = (ms: number) => {
    clock.current = ms;
    setNow(ms);
  };

  // words from before the history began: the replay starts from them, and they can be typed out too
  const bare = events?.length === 0 && doc ? ({ at: doc.song.updatedAt, kind: 'base', state: lyricStateOf(doc) } as EditEvent) : null;
  const tl = useMemo(() => buildTimeline(bare ? [bare] : (events ?? [])), [events]); // eslint-disable-line react-hooks/exhaustive-deps
  /** go here once the new timeline is laid out */
  const then = useRef<((t: typeof tl) => void) | null>(null);

  useEffect(() => {
    if (!visible || !doc) {
      setPlaying(false);
      return;
    }
    setEvents(null);
    setPart(null);
    void (async () => {
      await flushEditLog();
      setEvents(await repo.listEditEvents(await getDb(), doc.song.id));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, doc?.song.id]);

  // choose a speed that plays the whole thing in about 40 seconds, and start from the beginning
  useEffect(() => {
    if (!events) return;
    const fit = SPEEDS.find((s) => tl.duration / s <= 40000) ?? SPEEDS[SPEEDS.length - 1];
    setSpeed(fit);
    clock.current = 0;
    setNow(0);
    then.current?.(tl);
    then.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = Date.now();
    const tick = () => {
      const n = Date.now();
      clock.current = Math.min(tl.duration, clock.current + (n - last) * speed);
      last = n;
      setNow(clock.current);
      if (clock.current >= tl.duration) setPlaying(false);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, tl.duration]);

  const enough = tl.frames.length >= 3 || tl.frames.some((f) => f.pasted);
  const { state: view, caret } = useMemo(() => viewAtTime(tl, now), [tl, now]);
  const names = namesOf(view);
  const frame = tl.frames[Math.max(0, frameIndexAt(tl, now))];

  // keep the line being written in sight
  const scroll = useRef<ScrollViewInstance>(null);
  const ys = useRef<Record<string, number>>({});
  const tall = useRef(0);
  const at = caret ? `${caret.id}:${caret.line}` : '';
  useEffect(() => {
    if (!playing || !at) return;
    const y = (ys.current[at.slice(0, at.lastIndexOf(':'))] ?? 0) + (ys.current[at] ?? 0);
    scroll.current?.scrollTo({ y: Math.max(0, y - tall.current * 0.55), animated: true });
  }, [at, playing]);

  const load = async () => setEvents(await repo.listEditEvents(await getDb(), doc!.song.id));
  const chosen = part && stretch(tl, part.a, part.b);
  const openPart = () => {
    setPlaying(false);
    const i = tl.frames.findIndex((f) => f.pasted);
    const last = tl.frames.findLastIndex((f) => f.pasted);
    const made = tl.frames.filter((f) => f.human);
    // start with every paste highlighted
    if (i >= 0) setPart({ a: Math.max(0, tl.frames[i].at - leadOf(tl, i)), b: tl.frames[last].at });
    else if (made.length) setPart({ a: made[0].at, b: made[made.length - 1].at });
    else setPart({ a: 0, b: tl.duration });
  };
  const humanize = async () => {
    if (!doc || !chosen?.pasted.length) return;
    const db = await getDb();
    const walls = chosen.pasted.map((f) => f.wall);
    if (bare) await repo.addEditEvents(db, doc.song.id, [{ ...bare, at: walls[0] }]);
    await repo.addEditEvents(db, doc.song.id, walls.map((w) => ({ at: Date.now(), kind: 'human', from: w, to: w })));
    setPart(null);
    // watch it from just before
    then.current = (next) => {
      const first = next.frames.find((f) => f.human && f.wall <= walls[0] && f.at >= Math.min(part!.a, next.duration));
      seek(Math.max(0, (first?.at ?? 0) - 800));
      setPlaying(true);
    };
    await load();
  };
  const putBack = async () => {
    if (!doc || !chosen?.human.length) return;
    // a paste's own time is the last of the typing made up for it
    const from = chosen.human[0].wall;
    const end = tl.frames.findIndex((f) => f === chosen.human[chosen.human.length - 1]);
    let k = end;
    while (tl.frames[k + 1]?.human) k++;
    await repo.removeHumanized(await getDb(), doc.song.id, from, tl.frames[k].wall);
    setPart(null);
    await load();
    toast('Back to how it really went');
  };

  const clear = async () => {
    if (!doc || !(await confirm('Clear the replay history?', 'The song itself is not touched. Only the record of how it was written is removed.', 'Clear', true))) return;
    await repo.clearEditEvents(await getDb(), doc.song.id);
    forgetEditBase(doc.song.id);
    setEvents([]);
    toast('Replay history cleared');
  };

  const menu = async () => {
    const pick = await choose('This replay', [
      { label: 'Humanize what was pasted', value: 'human' },
      { label: 'Clear this history', value: 'clear', danger: true },
    ]);
    if (pick === 'human') openPart();
    if (pick === 'clear') void clear();
  };

  return (
    <BottomSheet visible={visible} onClose={() => (setPlaying(false), onClose())} title="Watch it being written" height={0.9} light testID="replay-sheet" headerRight={enough && !part ? <IconButton icon="ellipsis-horizontal" label="More for this replay" onPress={() => void menu()} testID="replay-menu" /> : undefined}>
      <View style={{ flex: 1 }}>
        {events === null ? (
          <Text style={{ color: t.textDim, padding: space.lg }}>Loading…</Text>
        ) : !enough ? (
          <Text style={{ color: t.textDim, padding: space.lg }} testID="replay-empty">
            Not enough history yet. From now on, every change you make to the words is remembered on this phone, so you can watch the song being written here.
          </Text>
        ) : (
          <>
            <Text style={{ color: t.textDim, fontSize: font.small, paddingHorizontal: space.lg }} testID="replay-caption">
              {describeReplay(tl)}
            </Text>
            <ScrollView ref={scroll} onLayout={(e) => (tall.current = e.nativeEvent.layout.height)} style={{ flex: 1 }} contentContainerStyle={{ padding: space.lg, paddingBottom: 80, gap: space.lg }} testID="replay-view">
              <Text style={[{ color: t.text }, displayText(t, 26)]} testID="replay-title">
                {view.title || 'Untitled'}
              </Text>
              {view.sections.map((s, i) => (
                <View key={s.id} onLayout={(e) => (ys.current[s.id] = e.nativeEvent.layout.y)} testID={`replay-section-${i}`}>
                  <View style={{ alignSelf: 'flex-start', backgroundColor: alpha(t.accent, 0.14), borderRadius: t.r.pill, paddingHorizontal: 10, paddingVertical: 3, marginBottom: 6 }}>
                    <Text style={{ color: t.chord, fontSize: font.small - 1, fontWeight: '700', letterSpacing: 0.9, textTransform: 'uppercase' }}>{names[i]}</Text>
                  </View>
                  {s.lines.map((l, k) => (
                    <Text key={k} onLayout={(e) => (ys.current[`${s.id}:${k}`] = e.nativeEvent.layout.y)} style={{ color: t.text, fontSize: t.lyric.fontSize, lineHeight: t.lyric.lineHeight, fontFamily: t.lyric.fontFamily, minHeight: t.lyric.lineHeight }}>
                      {caret && now < tl.duration && caret.id === s.id && caret.line === k ? (
                        <>
                          {l.slice(0, caret.col)}
                          <Text style={{ color: t.accent }}>|</Text>
                          {l.slice(caret.col)}
                        </>
                      ) : (
                        l
                      )}
                    </Text>
                  ))}
                </View>
              ))}
            </ScrollView>
            {part ? (
              <View style={{ padding: space.lg, gap: space.sm, borderTopWidth: 1, borderTopColor: t.border }} testID="replay-part">
                <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700' }}>Highlight the part to humanize</Text>
                {tl.duration > 0 && (
                  <>
                    <Range
                      from={part.a / tl.duration}
                      to={part.b / tl.duration}
                      marks={tl.frames.flatMap((f, i): { at: number; made: boolean }[] => (f.pasted ? [{ at: f.at / tl.duration, made: false }] : f.human && !tl.frames[i + 1]?.human ? [{ at: f.at / tl.duration, made: true }] : []))}
                      onChange={(a, b, x) => (setPart({ a: a * tl.duration, b: b * tl.duration }), seek(x * tl.duration))}
                      name={(v) => fmt(v * tl.duration)}
                    />
                    <Text style={{ color: t.textDim, fontSize: font.small }} testID="replay-part-time">
                      {fmt(part.a)} to {fmt(part.b)} · {day(tl.frames[Math.max(0, frameIndexAt(tl, part.a))].wall)} to {day(tl.frames[Math.max(0, frameIndexAt(tl, part.b))].wall)}
                    </Text>
                  </>
                )}
                <Text style={{ color: t.textDim, fontSize: font.small }} testID="replay-part-what">
                  {chosen!.pasted.length ? `${chosen!.pasted.length === 1 ? 'One paste' : `${chosen!.pasted.length} pastes`} in this part. It will be typed out at your own speed. What you really typed stays as it was.` : chosen!.human.length ? 'This part is already humanized.' : 'Nothing was pasted in this part, so there is nothing to change.'}
                </Text>
                <Row style={{ flexWrap: 'wrap' }}>
                  <Button kind="primary" title="Humanize" disabled={!chosen!.pasted.length} onPress={() => void humanize()} testID="replay-humanize" />
                  {!!chosen!.human.length && <Button title="Put the real one back" onPress={() => void putBack()} testID="replay-real" />}
                  <Button kind="ghost" title="Cancel" onPress={() => setPart(null)} testID="replay-part-cancel" />
                </Row>
              </View>
            ) : tl.duration === 0 ? (
              <View style={{ padding: space.lg, gap: space.sm, borderTopWidth: 1, borderTopColor: t.border }}>
                <Text style={{ color: t.textDim, fontSize: font.small }}>These words were here before the replay started keeping track, so there is nothing to play yet.</Text>
              </View>
            ) : (
            <View style={{ padding: space.lg, gap: space.sm, borderTopWidth: 1, borderTopColor: t.border }}>
              <Slider
                value={tl.duration ? now / tl.duration : 0}
                onChange={(v) => {
                  setPlaying(false);
                  seek(v * tl.duration);
                }}
                label="Scrub through the writing"
                testID="replay-slider"
              />
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={{ color: t.textDim, fontSize: font.small }} testID="replay-time">
                  {fmt(now)} / {fmt(tl.duration)} · {frame ? day(frame.wall) : ''}
                </Text>
              </Row>
              <Row style={{ flexWrap: 'wrap' }}>
                <Button
                  kind="primary"
                  icon={playing ? 'pause' : 'play'}
                  title={playing ? 'Pause' : now >= tl.duration ? 'Watch again' : 'Play'}
                  onPress={() => {
                    if (!playing && clock.current >= tl.duration) clock.current = 0;
                    setPlaying((p) => !p);
                  }}
                  testID="replay-play"
                />
                {SPEEDS.map((s) => (
                  <Chip key={s} label={`${s}×`} selected={speed === s} onPress={() => setSpeed(s)} testID={`replay-speed-${s}`} />
                ))}
              </Row>
            </View>
            )}
          </>
        )}
      </View>
    </BottomSheet>
  );
}
