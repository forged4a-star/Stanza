/** The launcher: pick a workspace inside a world (Songs, Story, Comics/Manga), plus the world's cast and tools. */
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Space } from '../../../core/worlds/resolve';
import { countsLabel } from '../../../core/worlds/format';
import { getDb } from '../../../db/client';
import { deleteWorld, listWorlds, OPEN_WORLD, touchWorld, updateWorld, type WorldSummary } from '../../../db/worlds';
import { WorldEditor } from '../../../features/worlds/WorldEditor';
import { WorldTabs } from '../../../features/worlds/WorldTabs';
import { WorldHomeList } from '../../../features/worlds/WorldLists';
import { useSettings } from '../../../store/settings';
import { confirm, toast } from '../../../ui/Dialogs';
import { Empty, Icon, IconButton, Row, cardStyle, pageStyle, type IconName } from '../../../ui/kit';
import { displayText, font, space, useTheme } from '../../../ui/theme';

interface SpaceCard {
  id: Space;
  title: string;
  icon: IconName;
  blurb: string;
  ready: boolean;
}

const SPACES: SpaceCard[] = [
  { id: 'songs', title: 'Songs', icon: 'musical-notes', blurb: 'Lyrics, chords, melody, takes and setlists.', ready: true },
  { id: 'story', title: 'Story', icon: 'book', blurb: 'Folders, chapters and scenes, outlines and a plot map.', ready: true },
  { id: 'comics', title: 'Comics / Manga', icon: 'grid', blurb: 'Pages and numbered panels: what is drawn, dialogue, captions, and your own art.', ready: true },
];

export default function Launcher() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [world, setWorld] = useState<WorldSummary | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    const db = await getDb();
    const w = (await listWorlds(db)).find((x) => x.id === id) ?? null;
    setWorld(w);
    if (w) {
      await touchWorld(db, w.id);
      if (useSettings.getState().world !== w.id) useSettings.getState().set({ world: w.id });
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const launch = (s: SpaceCard) => {
    if (!s.ready) {
      toast(`${s.title} arrives in the next update. Your world's characters and places will be ready for it.`);
      return;
    }
    const st = useSettings.getState();
    st.set({ lastSpace: s.id, world: id });
    if (s.id === 'comics') router.push(`/world/${id}/comics`);
    else if (s.id === 'story') router.push(`/world/${id}/stories`);
    else router.push(st.startScreen === 'write' ? '/write' : '/home');
  };

  const toChooser = () => (router.canGoBack() ? router.back() : router.replace('/worlds'));

  if (world === null)
    return (
      <View style={[pageStyle(t), { paddingTop: insets.top, justifyContent: 'center' }]} testID="launcher-page">
        <Empty icon="planet-outline" title="This world is gone" hint="It may have been deleted on another device." />
        <Pressable onPress={() => router.replace('/worlds')} style={{ alignSelf: 'center', padding: space.lg }} testID="switch-world">
          <Text style={{ color: t.accent, fontWeight: '700' }}>Choose a world</Text>
        </Pressable>
      </View>
    );

  const color = world?.kind === 'open' ? t.textDim : world?.color || t.accent;
  const wide = width >= 760;

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="launcher-page">
      <Row style={{ paddingHorizontal: space.xs, minHeight: 52, alignItems: 'center' }}>
        <IconButton icon="arrow-back" label="All worlds" onPress={toChooser} testID="switch-world" />
        <View style={{ flex: 1 }} />
        <IconButton icon="search" label="Search this world" onPress={() => router.push(`/world/${id}/search`)} testID="world-search" />
        <IconButton icon="create-outline" label="Edit world" onPress={() => setEditing(true)} testID="world-edit" />
      </Row>
      {world && t.preset.layout.worldHome === 'tabs' && <WorldTabs world={world} onOpenSongs={() => launch(SPACES[0])} />}
      {world && (t.preset.layout.worldHome === 'editorial' || t.preset.layout.worldHome === 'console') && (
        <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
          <WorldHomeList variant={t.preset.layout.worldHome} world={world} onLaunch={(sid) => launch(SPACES.find((x) => x.id === sid)!)} />
        </ScrollView>
      )}
      {world && t.preset.layout.worldHome === 'tiles' && (
        <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.md, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
          <View style={{ gap: 2, marginBottom: space.sm }}>
            <Row style={{ alignItems: 'center' }}>
              <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: color }} />
              <Text style={[{ flex: 1, color: t.text }, displayText(t, 30)]} accessibilityRole="header" numberOfLines={2} testID="launcher-name">
                {world.name}
              </Text>
            </Row>
            <Text style={{ color: t.textDim, fontSize: font.small }}>{countsLabel(world)}</Text>
          </View>

          <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.md }}>
            {SPACES.map((s) => (
              <Pressable
                key={s.id}
                onPress={() => launch(s)}
                accessibilityRole="button"
                accessibilityState={{ disabled: !s.ready }}
                accessibilityLabel={`${s.title}${s.ready ? '' : ', coming in the next update'}`}
                testID={`space-${s.id}`}
                style={({ pressed }) => [cardStyle(t, { padded: false }), { flex: wide ? 1 : undefined, minHeight: wide ? 220 : 120, overflow: 'hidden', opacity: s.ready ? 1 : 0.6 }, pressed && s.ready && { opacity: 0.85 }]}
              >
                <View style={{ flex: 1, padding: space.lg, gap: space.sm, justifyContent: 'space-between' }}>
                  <Row style={{ alignItems: 'center' }}>
                    <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: s.ready ? color : t.surface2, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={s.icon} size={26} color={s.ready ? '#fff' : t.textDim} />
                    </View>
                    <Text style={[{ flex: 1, color: t.text }, displayText(t, 24)]}>{s.title}</Text>
                    {s.ready && <Icon name="chevron-forward" size={22} color={t.textDim} />}
                  </Row>
                  <Text style={{ color: t.textDim, fontSize: font.body }}>{s.blurb}</Text>
                  {s.id === 'songs' ? (
                    <Text style={{ color: t.textFaint, fontSize: font.small }}>{`${world.songs} song${world.songs === 1 ? '' : 's'} · ${world.ideas} idea${world.ideas === 1 ? '' : 's'}`}</Text>
                  ) : s.id === 'story' ? (
                    <Text style={{ color: t.textFaint, fontSize: font.small }}>{`${world.stories} stor${world.stories === 1 ? 'y' : 'ies'}`}</Text>
                  ) : s.ready ? (
                    <Text style={{ color: t.textFaint, fontSize: font.small }}>{`${world.comics} comic${world.comics === 1 ? '' : 's'}`}</Text>
                  ) : (
                    <Text style={{ color: t.textFaint, fontSize: font.small, fontWeight: '700' }}>Coming in the next update</Text>
                  )}
                </View>
              </Pressable>
            ))}
          </View>

          <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700', marginTop: space.sm }}>THIS WORLD</Text>
          <Tool icon="people" title="Characters & places" sub={`${world.characters} character${world.characters === 1 ? '' : 's'} · ${world.places} place${world.places === 1 ? '' : 's'}`} onPress={() => router.push(`/world/${world.id}/cast`)} testID="world-cast" />
          <Tool
            icon="file-tray-stacked"
            title={world.kind === 'open' ? 'Organise Open World' : 'Organise'}
            sub={world.kind === 'open' ? 'Inbox, collections, tags, stale drafts, promote to a world' : 'Collections, tags, stale drafts'}
            onPress={() => router.push(`/world/${world.id}/organise`)}
            testID="world-organise"
          />
          {!!world.notes && world.kind !== 'open' && (
            <View style={[cardStyle(t, { padded: true }), { gap: 4 }]}>
              <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700' }}>Notes</Text>
              <Text style={{ color: t.text, fontSize: font.body }}>{world.notes}</Text>
            </View>
          )}
        </ScrollView>
      )}

      <WorldEditor
        visible={editing}
        world={world ?? null}
        onClose={() => setEditing(false)}
        onSave={async (d) => {
          await updateWorld(await getDb(), id, d);
          setEditing(false);
          void load();
        }}
        onDelete={
          world && world.id !== OPEN_WORLD
            ? async () => {
                const n = world.songs + world.ideas + world.setlists;
                const ok = await confirm(`Delete "${world.name}"?`, n ? `Its ${countsLabel({ ...world, characters: 0, places: 0 })} move to Open World. Its characters and places are deleted.` : 'Its characters and places are deleted.', 'Delete world', true);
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

function Tool({ icon, title, sub, onPress, testID }: { icon: IconName; title: string; sub: string; onPress: () => void; testID: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={({ pressed }) => [cardStyle(t, { padded: true }), pressed && { opacity: 0.85 }]}>
      <Row style={{ alignItems: 'center' }}>
        <Icon name={icon} size={22} color={t.accent} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700' }}>{title}</Text>
          <Text style={{ color: t.textDim, fontSize: font.small }}>{sub}</Text>
        </View>
        <Icon name="chevron-forward" size={20} color={t.textDim} />
      </Row>
    </Pressable>
  );
}
