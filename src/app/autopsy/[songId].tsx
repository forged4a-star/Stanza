/** Take one of your own songs apart: a note for every layer, the best and worst moment, and three changes. */
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SONGCRAFT } from '../../core/studio/songcraft';
import { AUTOPSY_LAYERS, autopsyProgress, type SongNotes } from '../../core/studio/songNotes';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { useSongNotes } from '../../features/song/useSongNotes';
import { useStudio } from '../../store/studio';
import { alpha } from '../../ui/color';
import { Button, Field, Group, ListItem, SectionTitle, ToggleRow } from '../../ui/kit';
import { Fill } from '../../ui/motion';
import { Page } from '../../ui/Page';
import { font, space, useTheme } from '../../ui/theme';

const LESSON = SONGCRAFT.find((l) => l.finish === 'autopsy')!;
const CHANGES = ['The change that matters most', 'The second', 'The third'];

export default function Autopsy() {
  const { songId } = useLocalSearchParams<{ songId: string }>();
  const t = useTheme();
  const { n, set } = useSongNotes(songId);
  const [song, setSong] = useState<{ title: string; takes: number } | null>(null);
  const finished = useStudio((x) => !!x.s.done[LESSON.id]);
  const edit = useStudio((x) => x.edit);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void (async () => {
        const db = await getDb();
        const doc = await repo.loadSong(db, songId);
        if (!live) return;
        if (!doc) return router.replace('/library');
        setSong({ title: doc.song.title || 'Untitled', takes: (await repo.listRecordings(db, songId)).length });
      })();
      return () => void (live = false);
    }, [songId])
  );
  const p = n && song ? autopsyProgress(n, song.takes) : null;
  useEffect(() => {
    if (p?.done && !finished) edit((s) => void ((s.done[LESSON.id] = 1), (s.drills[LESSON.id] = 1)));
  }, [p?.done, finished, edit]);
  if (!n || !song || !p) return <View style={{ flex: 1 }} />;

  const box = (label: string, ask: string, value: string, patch: (v: string) => Partial<SongNotes>, id: string) => (
    <Field key={id} label={label} value={value} onChangeText={(v) => set(patch(v))} placeholder={ask} multiline style={{ minHeight: 64, textAlignVertical: 'top', paddingTop: space.md }} testID={`autopsy-${id}`} />
  );
  return (
    <Page title="Autopsy" sub={song.title} home={`/song/${songId}`} backID="autopsy-back" testID="autopsy-page">
      <View style={{ gap: space.sm }}>
        <Fill value={p.filled / p.total} color={t.accent} track={alpha(t.text, 0.12)} height={4} />
        <Text style={{ color: t.textDim, fontSize: font.small + 1, lineHeight: 20 }} testID="autopsy-progress">
          {p.done ? 'All of it is full, and the top change is recorded.' : `${p.filled} of ${p.total} filled in. Listen once straight through, then section by section.`}
        </Text>
      </View>
      {AUTOPSY_LAYERS.map((l) => box(l.name, l.ask, n.layers[l.id] ?? '', (v) => ({ layers: { [l.id]: v } }), l.id))}
      <SectionTitle>What to do about it</SectionTitle>
      {box('Strongest moment', 'The part you’d keep if you lost the rest', n.best, (best) => ({ best }), 'best')}
      {box('Weakest moment', 'The part you’d skip', n.worst, (worst) => ({ worst }), 'worst')}
      {CHANGES.map((label, i) => box(label, 'One thing you’d change, and where', n.changes[i], (v) => ({ changes: n.changes.map((c, k) => (k === i ? v : c)) as SongNotes['changes'] }), `change-${i + 1}`))}
      <Group>
        <ListItem icon="create-outline" title="Open the song" subtitle="Make the top change" onPress={() => router.push(`/song/${songId}` as never)} testID="autopsy-song" />
        <ListItem icon="mic-outline" title="Record it" subtitle={song.takes ? `${song.takes} ${song.takes === 1 ? 'recording' : 'recordings'} so far` : 'No recordings yet'} onPress={() => router.push(`/song/${songId}?open=takes` as never)} testID="autopsy-record" />
        <ToggleRow icon="checkmark-circle-outline" label="I made the top change and recorded it" value={n.changed} onChange={(changed) => set({ changed })} testID="autopsy-changed" />
      </Group>
      {p.done && <Button kind="primary" icon="arrow-forward" title="Back to the lesson" onPress={() => router.push(`/learn/lesson/${LESSON.id}` as never)} testID="autopsy-lesson" />}
    </Page>
  );
}
