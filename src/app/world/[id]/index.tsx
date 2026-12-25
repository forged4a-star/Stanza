/** A world: one long scroll on its own background. Songs, story, comics, people, ideas, shows. */
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { countsLabel } from '../../../core/worlds/format';
import { getDb } from '../../../db/client';
import { deleteWorld, listWorlds, OPEN_WORLD, touchWorld, updateWorld, type WorldSummary } from '../../../db/worlds';
import { ContinueBlock, GoalsBlock, IdeaBlock, InboxBlock, MadeBlock, PinnedBlock, QuickBlock, RecentBlock, SetsBlock, StatusBlock } from '../../../features/home/blocks';
import { useHomeData } from '../../../features/home/useHomeData';
import { Painter } from '../../../features/worlds/Painter';
import { ComicShelf, Part, StoryShelf, Tile } from '../../../features/worlds/Shelves';
import { WorldEditor } from '../../../features/worlds/WorldEditor';
import { useSettings } from '../../../store/settings';
import { confirm } from '../../../ui/Dialogs';
import { Button, Empty, IconButton, Row, pageStyle } from '../../../ui/kit';
import { displayText, font, space, useTheme } from '../../../ui/theme';

const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;

export default function WorldPage() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [world, setWorld] = useState<WorldSummary | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [painting, setPainting] = useState(false);
  // the song list and new songs follow the world in use, so it has to be set before they load
  if (useSettings.getState().world !== id && id && world) useSettings.setState({ world: id });
  const { data, reload } = useHomeData();

  const load = useCallback(async () => {
    const db = await getDb();
    const w = (await listWorlds(db)).find((x) => x.id === id) ?? null;
    if (w && useSettings.getState().world !== w.id) {
      useSettings.getState().set({ world: w.id });
      reload();
    }
    setWorld(w);
    if (w) await touchWorld(db, w.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));

  if (world === null)
    return (
      <View style={[pageStyle(t), { paddingTop: insets.top, justifyContent: 'center' }]} testID="launcher-page">
        <Empty icon="planet-outline" title="This world is gone" hint="It may have been deleted on another device." />
        <Button kind="primary" title="See your worlds" onPress={() => router.replace('/worlds')} style={{ alignSelf: 'center' }} testID="switch-world" />
      </View>
    );
  if (!world) return <View style={pageStyle(t)} />;

  return (
    <View style={pageStyle(t)} testID="launcher-page">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + space.xs, paddingHorizontal: space.lg, paddingBottom: insets.bottom + space.xxl * 2, maxWidth: 820, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled" testID="world-scroll">
        <Row style={{ marginHorizontal: -space.sm, gap: 0 }}>
          <IconButton icon="arrow-back" label="All worlds" onPress={() => (router.canGoBack() ? router.back() : router.replace('/worlds'))} testID="switch-world" />
          <View style={{ flex: 1 }} />
          <IconButton icon="search" label="Search this world" onPress={() => router.push(`/world/${id}/search`)} testID="world-search" />
          <IconButton icon="color-fill-outline" label="Paint this world" onPress={() => setPainting(true)} testID="world-paint" />
          <IconButton icon="create-outline" label="Edit world" onPress={() => setEditing(true)} testID="world-edit" />
        </Row>
        <View style={{ marginTop: space.xxl * 2, marginBottom: space.xl, gap: space.xs }}>
          <Text style={[{ color: t.text, letterSpacing: -0.5 }, displayText(t, 46), { lineHeight: 50 }]} accessibilityRole="header" testID="launcher-name">
            {world.name}
          </Text>
          <Text style={{ color: t.textDim, fontSize: font.body }}>{countsLabel(world)}</Text>
          {!!world.notes && world.kind !== 'open' && <Text style={{ color: t.text, fontSize: font.body, marginTop: space.sm }}>{world.notes}</Text>}
        </View>

        {data.loaded && (
          <View testID="home">
            <QuickBlock />
            <ContinueBlock data={data} size="large" />
            {data.songs.length > 1 && <RecentBlock data={data} size="large" />}
            {data.songs.some((s) => s.pinned) && <PinnedBlock data={data} size="small" />}
            {data.songs.length > 0 && <StatusBlock data={data} />}
            {data.goals.length > 0 && <GoalsBlock data={data} />}
          </View>
        )}

        <StoryShelf world={id} />
        <ComicShelf world={id} />

        <Part title="People and places">
          <Tile icon="people-outline" color={t.accent} title="Characters and places" sub={`${n(world.characters, 'character')} · ${n(world.places, 'place')}`} onPress={() => router.push(`/world/${id}/cast`)} testID="world-cast" />
        </Part>

        {data.loaded && (
          <Part title="Ideas and shows">
            <IdeaBlock />
            <InboxBlock data={data} size="large" />
            <SetsBlock data={data} />
            {data.made.length > 0 && <MadeBlock data={data} />}
          </Part>
        )}

        <Part title="Keep it tidy">
          <Tile icon="file-tray-stacked-outline" color={t.accent} title={world.kind === 'open' ? 'Organise Open World' : 'Organise'} sub={world.kind === 'open' ? 'Collections, tags, stale drafts, promote to a world' : 'Collections, tags, stale drafts'} onPress={() => router.push(`/world/${id}/organise`)} testID="world-organise" />
          <Tile icon="trash-bin-outline" color={t.accent} title="Scrapyard" sub="Lines you cut, kept for later" onPress={() => router.push('/scrapyard')} testID="world-scrapyard" />
        </Part>
      </ScrollView>

      <Painter scope={id} name={world.name} visible={painting} onClose={() => setPainting(false)} />
      <WorldEditor
        visible={editing}
        world={world}
        onClose={() => setEditing(false)}
        onSave={async (d) => {
          await updateWorld(await getDb(), id, d);
          setEditing(false);
          void load();
        }}
        onDelete={
          world.id !== OPEN_WORLD
            ? async () => {
                const k = world.songs + world.ideas + world.setlists + world.stories + world.comics;
                const ok = await confirm(`Delete "${world.name}"?`, k ? `Its ${countsLabel({ ...world, characters: 0, places: 0 })} move to Open World. Its characters and places are deleted.` : 'Its characters and places are deleted.', 'Delete world', true);
                if (!ok) return;
                await deleteWorld(await getDb(), world.id);
                useSettings.getState().set({ world: OPEN_WORLD });
                setEditing(false);
                router.replace('/worlds');
              }
            : undefined
        }
      />
    </View>
  );
}
