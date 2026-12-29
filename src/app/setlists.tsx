/** Setlists: ordered runs of songs for a gig. */
import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { Pressable } from '../ui/motion';
import { router, useFocusEffect } from 'expo-router';
import { getDb } from '../db/client';
import * as repo from '../db/repo';
import { askText, choose, confirm } from '../ui/Dialogs';
import { Button, Empty, Icon, Row } from '../ui/kit';
import { Page } from '../ui/Page';
import { font, useTheme, displayText } from '../ui/theme';
import { currentWorldId } from '../store/world';

export default function Setlists() {
  const t = useTheme();
  const [lists, setLists] = useState<repo.SetlistSummary[]>([]);
  const load = useCallback(async () => setLists(await repo.listSetlists(await getDb(), currentWorldId())), []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const create = async () => {
    const name = await askText('New setlist', '', { placeholder: 'e.g. Friday at the bar', ok: 'Create' });
    if (name === null) return;
    const id = await repo.createSetlist(await getDb(), name, currentWorldId());
    router.push(`/setlist/${id}`);
  };
  const menu = async (l: repo.SetlistSummary) => {
    const v = await choose(l.name, [
      { label: 'Rename', value: 'rename' },
      { label: 'Delete setlist', value: 'delete', danger: true },
    ]);
    const db = await getDb();
    if (v === 'rename') {
      const name = await askText('Setlist name', l.name);
      if (name?.trim()) await repo.renameSetlist(db, l.id, name);
    } else if (v === 'delete' && (await confirm('Delete this setlist?', 'The songs stay in your library.', 'Delete', true))) await repo.deleteSetlist(db, l.id);
    void load();
  };

  return (
    <Page title="Setlists" home="/library" backID="setlists-back" testID="setlists" right={<Button compact kind="primary" icon="add" title="New" onPress={() => void create()} testID="new-setlist" />}>
      {lists.length === 0 && <Empty icon="list-outline" title="No setlists yet" hint="Put finished songs in order for a gig, with the key and capo for each, and play them back to back." />}
      {lists.map((l) => (
          <Pressable key={l.id} onPress={() => router.push(`/setlist/${l.id}`)} onLongPress={() => void menu(l)} style={({ pressed }) => [{ minHeight: 64, justifyContent: 'center' }, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityHint="Long-press for options" testID={`setlist-${l.name}`}>
            <Row>
              <Icon name="list" size={20} color={t.accent} />
              <Text style={[{ flex: 1, color: t.text }, displayText(t, 23)]} numberOfLines={1}>
                {l.name}
              </Text>
              <Text style={{ color: t.textFaint, fontSize: font.small }}>{`${l.songs} song${l.songs === 1 ? '' : 's'}`}</Text>
            </Row>
          </Pressable>
      ))}
    </Page>
  );
}
