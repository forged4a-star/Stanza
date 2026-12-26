/**
 * An older draft of the open song, as a page. Lines still in the song are dim;
 * lines you cut or rewrote are bright, and a tap brings one back.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sectionDisplayNames, type SnapshotWithData } from '../../core/model';
import { dayOf, fates, worthShowing } from '../../core/page/drafts';
import { quietName } from '../../core/page/place';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { flushSaves, useSong } from '../../store/song';
import { confirm, toast } from '../../ui/Dialogs';
import { FONT_FAMILIES, QUIET_ITALIC } from '../../ui/fontFamilies';
import { Pressable, Rise } from '../../ui/motion';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';

const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export function DraftPage() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const doc = useSong((s) => s.doc);
  const songId = doc?.song.id;
  const [drafts, setDrafts] = useState<SnapshotWithData[] | null>(null);
  const [at, setAt] = useState(0);
  const [undo, setUndo] = useState<{ run: () => void; where: string } | null>(null);
  /** brought back from here: true if it had a second row, whose room is kept so nothing jumps */
  const [brought, setBrought] = useState<Record<string, boolean>>({});
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    if (!songId) return void router.replace('/library');
    let on = true;
    void (async () => {
      await flushSaves();
      const db = await getDb();
      const now = useSong.getState().doc;
      const all: SnapshotWithData[] = [];
      for (const s of await repo.listSnapshots(db, songId)) {
        const full = await repo.getSnapshot(db, s.id);
        if (!on) return;
        if (full) all.push(full);
      }
      if (now) setDrafts(worthShowing(all, now));
    })();
    return () => {
      on = false;
    };
  }, [songId]);
  useEffect(() => {
    if (!undo) return;
    const id = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(id);
  }, [undo]);

  const draft = drafts?.[at];
  const fate = useMemo(() => (draft && doc ? fates(draft.data.sections, doc.sections) : {}), [draft, doc]);
  if (!doc) return null;
  const names = draft ? sectionDisplayNames(draft.data.sections) : [];
  const different = Object.values(fate).some((f) => f.is !== 'here');

  const go = (i: number) => {
    setAt(i);
    setUndo(null);
    setBrought({});
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const bring = (lineId: string) => {
    const f = fate[lineId];
    const got = useSong.getState().bringBack(draft!.data.sections, lineId);
    if (!got) return;
    setBrought((b) => ({ ...b, [lineId]: f.is === 'rewritten' && !!f.now }));
    const now = useSong.getState().doc!;
    const i = now.sections.findIndex((s) => s.id === got.sectionId);
    setUndo({ run: got.undo, where: quietName(sectionDisplayNames(now.sections)[i], now.sections[i].label) });
  };
  const all = async () => {
    if (!(await confirm('Bring this whole draft back?', 'The song goes back to how it was then. What you have now is kept as a draft.', 'Bring it back'))) return;
    await flushSaves();
    await repo.restoreSnapshot(await getDb(), draft!.id);
    await useSong.getState().reload();
    toast('That draft is the song again.');
    router.back();
  };

  return (
    <View style={{ flex: 1, paddingTop: insets.top + space.md }} testID="draft-page">
      <ScrollView ref={scroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.page}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace(`/song/${songId}`))} style={styles.back} accessibilityRole="button" testID="drafts-back">
          <Text style={{ color: t.textDim, fontSize: font.body }}>‹ Back</Text>
        </Pressable>
        <Text style={[displayText(t, 32), { fontFamily: FONT_FAMILIES.display.bold, color: t.text }]} accessibilityRole="header">
          {draft ? dayOf(draft.createdAt, Date.now()) : 'Older drafts'}
        </Text>
        {drafts && !draft && (
          <Text style={{ color: t.textDim, fontSize: font.body, lineHeight: 24, marginTop: space.sm }}>
            Nothing older yet. A draft is kept each time you open a song and each time you leave it.
          </Text>
        )}
        {draft && (
          <>
            <Text style={{ color: t.textDim, fontSize: font.body, lineHeight: 24, marginTop: 4 }} testID="draft-about">
              {clock(draft.createdAt)}
              {draft.label ? `  ·  ${draft.label}` : ''}
            </Text>
            <Text style={{ color: t.textDim, fontSize: font.body, lineHeight: 24 }}>{different ? 'Tap a bright line to bring it back.' : 'Every line here is still in the song.'}</Text>
            {draft.data.sections.map((s, i) => (
              <Rise key={draft.id + s.id} i={i} from={6} slow style={styles.section}>
                <Text style={[styles.name, { color: t.textDim }]} accessibilityRole="header">
                  {quietName(names[i], s.label)}
                </Text>
                {s.lines.map((l, k) => {
                  const f = fate[l.id];
                  if (!f) return <View key={l.id} style={{ height: 18 }} />;
                  if (f.is === 'here')
                    return (
                      <View key={l.id} style={styles.tap}>
                        <Text style={[styles.line, { color: t.textFaint }]} testID={`draft-line-${i}-${k}`}>
                          {l.text}
                        </Text>
                        {brought[l.id] && <Text style={[styles.note, { color: t.textFaint }]}>back in the song</Text>}
                      </View>
                    );
                  return (
                    <Pressable key={l.id} fixed onPress={() => bring(l.id)} style={styles.tap} accessibilityRole="button" accessibilityLabel={`${l.text}. ${f.is === 'gone' ? 'Cut since then.' : `Now: ${f.now || 'empty'}.`}`} accessibilityHint="Brings this line back" testID={`draft-line-${i}-${k}`}>
                      <Text style={[styles.line, { color: t.text }]}>{l.text}</Text>
                      {f.is === 'rewritten' && !!f.now && <Text style={[styles.note, { color: t.textDim }]}>now: {f.now}</Text>}
                    </Pressable>
                  );
                })}
              </Rise>
            ))}
            <Pressable onPress={() => void all()} style={styles.back} accessibilityRole="button" testID="draft-all">
              <Text style={{ color: t.textDim, fontFamily: QUIET_ITALIC, fontSize: 16 }}>bring all of it back</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
      {draft && (
        <View style={{ paddingBottom: insets.bottom + space.md }}>
          <Text style={[styles.hint, { color: t.textDim }]} accessibilityLiveRegion="polite" testID="draft-hint">
            {undo ? `Back in ${undo.where}.` : ''}
          </Text>
          <View style={styles.bar}>
            <Step word="earlier" press={at < drafts!.length - 1 ? () => go(at + 1) : null} />
            {undo && <Step word="undo" press={() => (undo.run(), setUndo(null))} />}
            <Step word="later" press={at > 0 ? () => go(at - 1) : null} end />
          </View>
        </View>
      )}
    </View>
  );
}

function Step({ word, press, end }: { word: string; press: (() => void) | null; end?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={press ?? undefined} disabled={!press} style={[styles.step, word === 'undo' && styles.mid, end && { alignItems: 'flex-end' }, !press && { opacity: 0 }]} accessibilityRole="button" accessibilityElementsHidden={!press} importantForAccessibility={press ? 'auto' : 'no-hide-descendants'} testID={`draft-${word}`}>
      <Text style={{ color: t.text, fontSize: font.body + 1 }}>{word}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.xl, paddingBottom: 48, maxWidth: 760, width: '100%', alignSelf: 'center' },
  back: { minHeight: TAP, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: space.xl },
  section: { marginTop: space.xl },
  name: { fontFamily: QUIET_ITALIC, fontSize: 16, lineHeight: 22, marginBottom: 6 },
  line: { fontFamily: FONT_FAMILIES.display.regular, fontSize: 20, lineHeight: 32 },
  tap: { minHeight: 42, justifyContent: 'center' },
  note: { fontFamily: QUIET_ITALIC, fontSize: 15, lineHeight: 21, paddingBottom: 6 },
  hint: { textAlign: 'center', fontSize: 15, lineHeight: 22, minHeight: 22 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.xl, maxWidth: 760, width: '100%', alignSelf: 'center' },
  step: { minWidth: 88, minHeight: 56, justifyContent: 'center' },
  mid: { alignItems: 'center' },
});
