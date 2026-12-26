/** Full-screen Inbox: loose ideas, ready to start a song or join one. */
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { openSong } from '../features/nav/openSong';
import { useFocusEffect } from 'expo-router';
import type { Idea, Recording } from '../core/model';
import { deleteAudio } from '../audio/storage';
import { getDb } from '../db/client';
import * as repo from '../db/repo';
import { startCapture, useCapturePhase } from '../features/capture/capture';
import { addTextIdea } from '../features/inbox/InboxSheet';
import { TakeRow, useTakePlayer } from '../features/takes/TakesSheet';
import { choose, toast } from '../ui/Dialogs';
import { Button, Empty, IconButton, Row } from '../ui/kit';
import { Page } from '../ui/Page';
import { font, space, useTheme } from '../ui/theme';
import { currentWorldId } from '../store/world';

type Item = Idea & { recording: Recording | null };

export default function InboxScreen() {
  const t = useTheme();
  const [items, setItems] = useState<Item[]>([]);
  const player = useTakePlayer();
  const phase = useCapturePhase();
  const load = useCallback(async () => setItems(await repo.listIdeas(await getDb(), false, currentWorldId())), []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load, phase])
  );

  const send = async (it: Item) => {
    const db = await getDb();
    const songs = await repo.listSongs(db, { sort: 'opened', world: currentWorldId() });
    const v = await choose('Put this idea in…', [{ label: 'A new song', value: '__new' }, ...songs.slice(0, 12).map((s) => ({ label: s.title || 'Untitled', value: s.id }))]);
    if (!v) return;
    let songId = v;
    if (v === '__new') songId = (await repo.createSong(db, { world: currentWorldId(), title: it.kind === 'text' ? it.text.split('\n')[0].slice(0, 40) : '' })).song.id;
    await repo.useIdea(db, it.id, songId, null);
    toast('Added');
    openSong(songId);
  };

  return (
    <Page title="Inbox" sub="Loose lines, chords and hums, waiting for a song." home="/library">
      <Row>
        <Button compact title="Line" icon="add" onPress={async () => (await addTextIdea('text')) && load()} style={{ flex: 1 }} testID="inbox-add-line" />
        <Button compact title="Chords" icon="add" onPress={async () => (await addTextIdea('chords')) && load()} style={{ flex: 1 }} />
        <Button compact title="Hum" icon="mic" onPress={() => startCapture({ songId: null, label: 'Idea' })} style={{ flex: 1 }} />
      </Row>
        {items.length === 0 && <Empty icon="file-tray-outline" title="Nothing waiting" hint="Capture a line, a hum or a chord loop. Open a song and drag ideas in from the Inbox sheet." />}
        {items.map((it) => (
          <View key={it.id} style={[styles.row, { borderBottomColor: t.border }]}>
            {it.kind === 'audio' && it.recording ? (
              <View style={{ flex: 1, marginLeft: -space.lg }}>
                <TakeRow rec={it.recording} player={player} onChanged={load} />
              </View>
            ) : (
              <View style={{ flex: 1, paddingVertical: space.md }}>
                <Text style={{ color: t.textDim, fontSize: font.tiny, fontWeight: '700' }}>{it.kind === 'chords' ? 'CHORDS' : 'LINE'}</Text>
                <Text style={{ color: t.text, fontSize: font.lyric - 1 }}>{it.text}</Text>
              </View>
            )}
            <IconButton icon="arrow-redo-outline" label="Put in a song" onPress={() => send(it)} />
            {it.kind !== 'audio' && (
              <IconButton
                icon="trash-outline"
                label="Delete idea"
                color={t.textFaint}
                onPress={async () => {
                  const f = await repo.deleteIdea(await getDb(), it.id);
                  if (f) await deleteAudio(f);
                  void load();
                }}
              />
            )}
          </View>
        ))}
    </Page>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingRight: space.sm } });
