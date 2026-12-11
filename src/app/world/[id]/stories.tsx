/** A world's stories: start one, open one, rename, set a word goal, delete with undo. */
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb } from '../../../db/client';
import { createStory, deleteStory, listStories, restoreStory, updateStory, type StorySummary } from '../../../db/stories';
import { useWorld } from '../../../features/worlds/useWorld';
import { useSettings } from '../../../store/settings';
import { askText, choose, toast } from '../../../ui/Dialogs';
import { Button, Empty, IconButton, ListItem, Row, pageStyle } from '../../../ui/kit';
import { displayText, font, space, TAP, useTheme } from '../../../ui/theme';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export default function Stories() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { world } = useWorld(id);
  const [items, setItems] = useState<StorySummary[] | null>(null);
  const load = useCallback(async () => setItems(await listStories(await getDb(), id)), [id]);
  useFocusEffect(
    useCallback(() => {
      if (useSettings.getState().lastSpace !== 'story' || useSettings.getState().world !== id) useSettings.getState().set({ lastSpace: 'story', world: id });
      void load();
    }, [load, id])
  );

  const create = async () => {
    const title = await askText('New story', '', { placeholder: 'e.g. The Long Wash', ok: 'Create' });
    if (title === null) return;
    const st = await createStory(await getDb(), { world: id, title });
    router.push(`/story/${st.id}`);
  };

  const menu = async (st: StorySummary) => {
    const pick = await choose(st.title, [
      { label: 'Rename', value: 'rename' },
      { label: st.goalWords ? `Word goal (${st.goalWords})` : 'Set a word goal', value: 'goal' },
      { label: 'Delete', value: 'delete', danger: true },
    ]);
    const db = await getDb();
    if (pick === 'rename') {
      const title = await askText('Rename story', st.title, { ok: 'Rename' });
      if (title?.trim()) await updateStory(db, st.id, { title });
    } else if (pick === 'goal') {
      const g = await askText('Word goal', st.goalWords ? String(st.goalWords) : '', { placeholder: 'e.g. 50000 (0 for none)', ok: 'Set' });
      if (g !== null) await updateStory(db, st.id, { goalWords: Number(g.replace(/\D/g, '')) || 0 });
    } else if (pick === 'delete') {
      await deleteStory(db, st.id);
      toast(`Deleted ${st.title}`, { label: 'Undo', run: () => void getDb().then((d) => restoreStory(d, st.id)).then(load) });
    }
    void load();
  };

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="stories-page">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/world/${id}`))} testID="stories-back" />
        <View style={{ flex: 1 }}>
          <Text style={[{ color: t.text }, displayText(t, font.title + 2)]} accessibilityRole="header">
            Stories
          </Text>
          {!!world && <Text style={{ color: t.textDim, fontSize: font.small }}>{world.name}</Text>}
        </View>
        <Button compact kind="primary" icon="add" title="New story" onPress={() => void create()} testID="new-story" />
      </Row>
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl + insets.bottom, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
        {items && items.length === 0 && (
          <Empty icon="book-outline" title="No stories yet" hint="A story is a manuscript of folders and sections, written as prose or as an outline, with a plot map of acts and beats beside it." />
        )}
        {(items ?? []).map((st) => (
          <ListItem
            key={st.id}
            icon="book-outline"
            title={st.title}
            subtitle={`${plural(st.sections, 'section')} · ${plural(st.words, 'word')}${st.goalWords ? ` of ${st.goalWords}` : ''}`}
            onPress={() => router.push(`/story/${st.id}`)}
            onLongPress={() => void menu(st)}
            testID={`story-${st.title}`}
            right={<IconButton icon="ellipsis-horizontal" label={`More for ${st.title}`} onPress={() => void menu(st)} testID={`story-menu-${st.title}`} />}
          />
        ))}
      </ScrollView>
    </View>
  );
}
