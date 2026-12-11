/** A world's comics and manga: start one, open one, rename, switch reading order, delete with undo. */
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb } from '../../../db/client';
import { createComic, deleteComic, listComics, restoreComic, updateComic, type ComicSummary } from '../../../db/comics';
import { useWorld } from '../../../features/worlds/useWorld';
import { useSettings } from '../../../store/settings';
import { askText, choose, toast } from '../../../ui/Dialogs';
import { Button, Empty, IconButton, ListItem, Row, pageStyle } from '../../../ui/kit';
import { displayText, font, space, TAP, useTheme } from '../../../ui/theme';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export default function Comics() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { world } = useWorld(id);
  const [items, setItems] = useState<ComicSummary[] | null>(null);
  const load = useCallback(async () => setItems(await listComics(await getDb(), id)), [id]);
  useFocusEffect(
    useCallback(() => {
      if (useSettings.getState().lastSpace !== 'comics' || useSettings.getState().world !== id) useSettings.getState().set({ lastSpace: 'comics', world: id });
      void load();
    }, [load, id])
  );

  const create = async () => {
    const title = await askText('New comic', '', { placeholder: 'e.g. This is Soap #1', ok: 'Create' });
    if (title === null) return;
    const c = await createComic(await getDb(), { world: id, title });
    router.push(`/comic/${c.id}`);
  };

  const menu = async (c: ComicSummary) => {
    const pick = await choose(c.title, [
      { label: 'Rename', value: 'rename' },
      { label: c.manga ? 'Read left to right (comic)' : 'Read right to left (manga)', value: 'order' },
      { label: 'Delete', value: 'delete', danger: true },
    ]);
    const db = await getDb();
    if (pick === 'rename') {
      const title = await askText('Rename comic', c.title, { ok: 'Rename' });
      if (title?.trim()) await updateComic(db, c.id, { title });
    } else if (pick === 'order') await updateComic(db, c.id, { manga: !c.manga });
    else if (pick === 'delete') {
      await deleteComic(db, c.id);
      toast(`Deleted ${c.title}`, { label: 'Undo', run: () => void getDb().then((d) => restoreComic(d, c.id)).then(load) });
    }
    void load();
  };

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="comics-page">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/world/${id}`))} testID="comics-back" />
        <View style={{ flex: 1 }}>
          <Text style={[{ color: t.text }, displayText(t, font.title + 2)]} accessibilityRole="header">
            Comics
          </Text>
          {!!world && <Text style={{ color: t.textDim, fontSize: font.small }}>{world.name}</Text>}
        </View>
        <Button compact kind="primary" icon="add" title="New comic" onPress={() => void create()} testID="new-comic" />
      </Row>
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl + insets.bottom, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
        {items && items.length === 0 && (
          <Empty icon="grid-outline" title="No comics yet" hint="A comic is pages of numbered panels: what's drawn, then the dialogue, captions and sound effects. Attach your own art to any panel or page." />
        )}
        {(items ?? []).map((c) => (
          <ListItem
            key={c.id}
            icon={c.manga ? 'book-outline' : 'grid-outline'}
            title={c.title}
            subtitle={`${plural(c.pages, 'page')} · ${plural(c.panels, 'panel')}${c.manga ? ' · Manga (right to left)' : ''}`}
            onPress={() => router.push(`/comic/${c.id}`)}
            onLongPress={() => void menu(c)}
            testID={`comic-${c.title}`}
            right={<IconButton icon="ellipsis-horizontal" label={`More for ${c.title}`} onPress={() => void menu(c)} testID={`comic-menu-${c.title}`} />}
          />
        ))}
      </ScrollView>
    </View>
  );
}
