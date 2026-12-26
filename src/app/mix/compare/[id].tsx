/** The raw draft beside the song now. Anything can come back. Then it is kept. */
import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { pairUp } from '../../../core/mix/compare';
import type { SnapshotWithData } from '../../../core/model';
import { getDb } from '../../../db/client';
import * as repo from '../../../db/repo';
import { getWorld, worldOf } from '../../../db/worlds';
import { LearnPage } from '../../../features/learn/parts';
import { Big, Name, Say, Way } from '../../../features/mix/bits';
import { toSong, useMixSong } from '../../../features/mix/useMixSong';
import { MoveToWorld } from '../../../features/worlds/MoveToWorld';
import { useMix } from '../../../store/mix';
import { flushSaves, useSong } from '../../../store/song';
import { useStudio } from '../../../store/studio';
import { toast } from '../../../ui/Dialogs';
import { FONT_FAMILIES } from '../../../ui/fontFamilies';
import { Button, Field } from '../../../ui/kit';
import { Pressable } from '../../../ui/motion';
import { space, useTheme } from '../../../ui/theme';

export default function Compare() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { doc, mix } = useMixSong(id);
  const [raw, setRaw] = useState<SnapshotWithData | null | undefined>(undefined);
  const [world, setWorld] = useState<{ id: string; name: string } | null>(null);
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const rawId = mix?.raw;
  useEffect(() => {
    void getDb().then(async (db) => setRaw(rawId ? await repo.getSnapshot(db, rawId) : null));
  }, [rawId]);
  useEffect(() => {
    void getDb().then(async (db) => {
      const at = await worldOf(db, 'song', id);
      const w = at && (await getWorld(db, at));
      if (w) setWorld({ id: w.id, name: w.name });
    });
  }, [id]);
  const parts = useMemo(() => (raw && doc ? pairUp(raw.data.sections, doc.sections) : []), [raw, doc]);
  if (!doc || !mix || raw === undefined) return <LearnPage title="Side by side" testID="compare-page" home={`/mix/song/${id}`}>{null}</LearnPage>;

  const bring = (lineId: string) => {
    const got = useSong.getState().bringBack(raw!.data.sections, lineId);
    if (got) toast('Back in the song.', { label: 'Undo', run: got.undo });
    else toast('That line is locked. Hold it on the page to unlock it.');
  };
  const keep = async () => {
    setBusy(true);
    await flushSaves();
    const kept = await repo.createSnapshot(await getDb(), id, mix.taken ? 'With the coach' : 'Developed');
    setBusy(false);
    if (!kept) return toast('Couldn’t save the version. Try again.');
    useMix.getState().put(id, { done: 1 });
    useStudio.getState().edit((s) => void (s.drills[mix.lesson] = 1));
    toast('Kept. Both versions are in Older drafts.');
    toSong(id);
  };
  const word = { fontFamily: FONT_FAMILIES.display.regular, fontSize: 17, lineHeight: 25 };
  const changed = parts.some((p) => p.rows.some((r) => !r.same));

  return (
    <LearnPage title="Side by side" testID="compare-page" home={`/mix/song/${id}`}>
      <Big>{changed ? 'What got clearer?' : 'Nothing has changed yet'}</Big>
      <Say>{!raw ? 'The older version isn’t here any more, so there’s nothing to compare with.' : changed ? 'Did anything true get lost? Tap a line on the left to bring it back.' : 'That’s fine, if it already says it.'}</Say>
      {raw && (
        <View style={{ flexDirection: 'row', gap: space.lg, marginTop: space.lg }}>
          <View style={{ flex: 1 }}><Name>{mix.taken ? 'before' : 'raw'}</Name></View>
          <View style={{ flex: 1 }}><Name>now</Name></View>
        </View>
      )}
      {parts.map((p, i) => (
        <View key={p.id} style={{ marginBottom: space.lg }}>
          <Name>{p.name.toLowerCase()}</Name>
          {p.rows.map((r, k) => (
            <View key={k} style={{ flexDirection: 'row', gap: space.lg }}>
              <View style={{ flex: 1 }}>
                {r.was && r.same && <Text style={[word, { color: t.textDim, paddingVertical: 6 }]}>{r.was.text}</Text>}
                {r.was && !r.same && (
                  <Pressable onPress={() => bring(r.was!.id)} style={{ minHeight: 44, justifyContent: 'center', paddingVertical: 6 }} accessibilityRole="button" accessibilityLabel={r.was.text} accessibilityHint="Brings this line back" testID={`was-${i}-${k}`}>
                    <Text style={[word, { color: t.accent }]}>{r.was.text}</Text>
                  </Pressable>
                )}
              </View>
              <View style={{ flex: 1 }}>{r.now && <Text style={[word, { color: r.same ? t.textDim : t.text, paddingVertical: r.same ? 6 : 9 }]} testID={`now-${i}-${k}`}>{r.now.text}</Text>}</View>
            </View>
          ))}
        </View>
      ))}
      <View style={{ gap: space.md, marginTop: space.lg }}>
        <Field label="Name" value={doc.song.title} onChangeText={(v) => useSong.getState().setTitle(v)} placeholder="Untitled" testID="compare-title" />
        <Way onPress={() => setMoving(true)} testID="compare-world">{`In ${world?.name ?? 'this world'}. Move it somewhere else`}</Way>
        <Button kind="primary" title="Keep both versions" busy={busy} onPress={() => void keep()} style={{ minHeight: 56 }} testID="compare-keep" />
        <Way onPress={() => toSong(id)} testID="compare-write">Keep writing</Way>
      </View>
      <MoveToWorld target={moving && world ? { type: 'song', id, title: doc.song.title, fromWorld: world.id } : null} onClose={() => setMoving(false)} onMoved={(w, name) => setWorld({ id: w, name })} />
    </LearnPage>
  );
}
