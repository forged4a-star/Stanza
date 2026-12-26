/** A world: one long scroll on its own background. Songs, story, comics, people, ideas, shows. */
import { useCallback, useState } from 'react';
import { Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { countsLabel } from '../../../core/worlds/format';
import { getDb } from '../../../db/client';
import { deleteWorld, listWorlds, OPEN_WORLD, touchWorld, updateWorld, type WorldSummary } from '../../../db/worlds';
import { ContinueBlock, GoalsBlock, IdeaBlock, InboxBlock, MadeBlock, PinnedBlock, QuickBlock, RecentBlock, SetsBlock, StatusBlock } from '../../../features/home/blocks';
import { useHomeData } from '../../../features/home/useHomeData';
import { Big } from '../../../features/worlds/Big';
import { Painter } from '../../../features/worlds/Painter';
import { ComicShelf, Part, StoryShelf, Tile } from '../../../features/worlds/Shelves';
import { WorldEditor } from '../../../features/worlds/WorldEditor';
import { useSettings } from '../../../store/settings';
import { confirm } from '../../../ui/Dialogs';
import { Button, Empty, IconButton, Row, pageStyle } from '../../../ui/kit';
import { wash } from '../../../ui/Backdrop';
import { NATIVE, Rise, ScrollY, useValue } from '../../../ui/motion';
import { displayText, font, space, TAP, useTheme } from '../../../ui/theme';

const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;

export default function WorldPage() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const scroll = useValue(0);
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

  // the first view is the welcome: the name low on its wallpaper, and the way back into your song under it
  const welcome = Math.max(220, Math.min(height * 0.5, 460));
  const fade = (from: number, to: number) => scroll.interpolate({ inputRange: [from, to], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <View style={pageStyle(t)} testID="launcher-page">
      {/* the wallpaper sinks as you go in */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, wash(t), { opacity: scroll.interpolate({ inputRange: [0, welcome * 1.4], outputRange: [0, 0.82], extrapolate: 'clamp' }) }]} />
      <ScrollY.Provider value={scroll}>
        <Animated.ScrollView
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], { useNativeDriver: NATIVE })}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: insets.bottom + space.xxl * 3, maxWidth: 820, width: '100%', alignSelf: 'center' }}
          keyboardShouldPersistTaps="handled"
          testID="world-scroll"
        >
          <View style={{ minHeight: welcome, paddingTop: insets.top + TAP + space.xl, justifyContent: 'flex-end', gap: space.xs, marginBottom: space.xl }}>
            {/* it travels up from where it stood on the opening */}
            <Rise from={Math.round(height * 0.3)} slow>
              <Big testID="launcher-name">{world.name}</Big>
            </Rise>
            <Rise i={2}>
              <Text style={{ color: t.textDim, fontSize: font.body + 1 }}>{countsLabel(world)}</Text>
              {!!world.notes && world.kind !== 'open' && <Text style={{ color: t.text, fontSize: font.body, lineHeight: 23, marginTop: space.sm }}>{world.notes}</Text>}
            </Rise>
          </View>

          {data.loaded && (
            <View testID="home">
              <Rise i={3} from={22}>
                <ContinueBlock data={data} />
              </Rise>
              <Rise i={4} from={22}>
                <QuickBlock />
              </Rise>
              <Rise i={5} from={22}>
                {data.songs.length > 0 && <StatusBlock data={data} />}
                {data.songs.some((s) => s.pinned) && <PinnedBlock data={data} />}
                {data.songs.length > 1 && <RecentBlock data={data} />}
                {data.goals.length > 0 && <GoalsBlock data={data} />}
              </Rise>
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
            <InboxBlock data={data} />
            <SetsBlock data={data} />
            {data.made.length > 0 && <MadeBlock data={data} />}
          </Part>
        )}

        <Part title="Keep it tidy">
          <Tile icon="file-tray-stacked-outline" color={t.accent} title={world.kind === 'open' ? 'Organise Open World' : 'Organise'} sub={world.kind === 'open' ? 'Collections, tags, stale drafts, promote to a world' : 'Collections, tags, stale drafts'} onPress={() => router.push(`/world/${id}/organise`)} testID="world-organise" />
          <Tile icon="trash-bin-outline" color={t.accent} title="Scrapyard" sub="Lines you cut, kept for later" onPress={() => router.push('/scrapyard')} testID="world-scrapyard" />
        </Part>
        </Animated.ScrollView>
      </ScrollY.Provider>

      {/* the bar: clear over the wallpaper, solid with the name in it once the big one has gone by */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + space.xs, paddingHorizontal: space.sm }} pointerEvents="box-none">
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: t.page.from, opacity: fade(welcome - 90, welcome - 40) }]} />
        <Row style={{ gap: 0, minHeight: TAP + space.xs }}>
          <IconButton icon="arrow-back" label="All worlds" onPress={() => (router.canGoBack() ? router.back() : router.replace('/worlds'))} testID="switch-world" />
          <Animated.View pointerEvents="none" style={{ flex: 1, opacity: fade(welcome - 60, welcome - 10), transform: [{ translateY: scroll.interpolate({ inputRange: [welcome - 60, welcome - 10], outputRange: [10, 0], extrapolate: 'clamp' }) }] }} aria-hidden>
            <Text style={[{ color: t.text }, displayText(t, 19)]} numberOfLines={1}>
              {world.name}
            </Text>
          </Animated.View>
          <IconButton icon="search" label="Search this world" onPress={() => router.push(`/world/${id}/search`)} testID="world-search" />
          <IconButton icon="color-fill-outline" label="Paint this world" onPress={() => setPainting(true)} testID="world-paint" />
          <IconButton icon="create-outline" label="Edit world" onPress={() => setEditing(true)} testID="world-edit" />
        </Row>
      </View>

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
