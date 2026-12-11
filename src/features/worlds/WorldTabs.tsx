/**
 * The world home in the tab layouts: the world's poster, then edge-to-edge
 * tabs for Songs, Story, Comics and Cast. Songs lists this world's songs and
 * ideas and opens the Songs workspace; Story and Comics say when they arrive.
 */
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { countsLabel } from '../../core/worlds/format';
import type { Space } from '../../core/worlds/resolve';
import { getDb } from '../../db/client';
import { listIdeas, listSongs, type SongListItem } from '../../db/repo';
import { listEntities, type WorldEntity, type WorldSummary } from '../../db/worlds';
import { Button, Icon, ListItem, type IconName } from '../../ui/kit';
import { displayText, font, space, useTheme, type Theme } from '../../ui/theme';
import { Poster } from './Poster';

type Tab = Space | 'cast';

const TABS: { id: Tab; title: string; testID: string; ready: boolean }[] = [
  { id: 'songs', title: 'Songs', testID: 'wtab-songs', ready: true },
  { id: 'story', title: 'Story', testID: 'space-story', ready: false },
  { id: 'comics', title: 'Comics', testID: 'space-comics', ready: false },
  { id: 'cast', title: 'Cast', testID: 'wtab-cast', ready: true },
];

const SOON: Record<'story' | 'comics', { title: string; icon: IconName; blurb: string }> = {
  story: { title: 'Story', icon: 'book-outline', blurb: 'Folders, chapters and scenes, outlines and a plot map.' },
  comics: { title: 'Comics / Manga', icon: 'grid-outline', blurb: 'Pages and numbered panels: what is drawn, dialogue, captions, and your own art on each panel.' },
};

export const labelStyle = (t: Theme) => ({ color: t.textDim, fontSize: font.tiny + 1, letterSpacing: 1.2, textTransform: 'uppercase' as const, ...(t.preset.labelFont ? { fontFamily: t.preset.labelFont } : { fontWeight: '700' as const }) });

export function WorldTabs({ world, onOpenSongs }: { world: WorldSummary; onOpenSongs: () => void }) {
  const t = useTheme();
  const [tab, setTab] = useState<Tab>('songs');
  const [songs, setSongs] = useState<SongListItem[]>([]);
  const [ideas, setIdeas] = useState<{ id: string; text: string }[]>([]);
  const [cast, setCast] = useState<WorldEntity[]>([]);
  const load = useCallback(async () => {
    const db = await getDb();
    setSongs((await listSongs(db, { world: world.id, sort: 'updated' })).slice(0, 30));
    setIdeas((await listIdeas(db, false, world.id)).slice(0, 8));
    setCast(await listEntities(db, world.id));
  }, [world.id]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const color = world.kind === 'open' ? null : world.color || t.accent;
  const label = labelStyle(t);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: space.xxl, maxWidth: 900, width: '100%', alignSelf: 'center' }} testID="world-tabs">
      <Poster t={t} color={color} style={{ height: 168, padding: space.lg, justifyContent: 'flex-end', borderBottomWidth: t.preset.line, borderBottomColor: t.border }}>
        <Text style={[label, { color: t.preset.spaces.songs }]}>{world.kind === 'open' ? 'Open World' : 'World'}</Text>
        <Text style={[{ color: t.text }, displayText(t, 32)]} accessibilityRole="header" numberOfLines={2} testID="launcher-name">
          {world.name}
        </Text>
        <Text style={label}>{countsLabel(world)}</Text>
      </Poster>

      <View style={{ flexDirection: 'row', borderBottomWidth: t.preset.line, borderBottomColor: t.border, backgroundColor: t.bg }} accessibilityRole="tablist">
        {TABS.map((x) => {
          const on = tab === x.id;
          const accent = x.id === 'cast' ? t.accent : t.preset.spaces[x.id];
          return (
            <Pressable
              key={x.id}
              onPress={() => setTab(x.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              aria-selected={on}
              accessibilityLabel={`${x.title}${x.ready ? '' : ', coming in the next update'}`}
              testID={x.testID}
              style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: on ? accent : 'transparent', marginBottom: -t.preset.line }}
            >
              <Text style={[label, { color: on ? t.text : x.ready ? t.textDim : t.textFaint, fontSize: font.small }]}>{x.title}</Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'songs' && (
        <View>
          <View style={{ padding: space.lg, gap: space.sm }}>
            <Button kind="primary" icon="musical-notes" title="Open Songs" onPress={onOpenSongs} testID="space-songs" style={{ alignSelf: 'stretch' }} />
            <Text style={{ color: t.textDim, fontSize: font.small }}>Lyrics, chords, melody, takes and setlists for this world.</Text>
          </View>
          <Text style={[label, { paddingHorizontal: space.lg, marginBottom: space.xs }]}>{`Songs · ${world.songs}`}</Text>
          {songs.length === 0 ? (
            <Text style={{ color: t.textFaint, fontSize: font.small, paddingHorizontal: space.lg, paddingBottom: space.md }}>No songs yet. Open Songs to start one.</Text>
          ) : (
            songs.map((s) => <ListItem key={s.id} title={s.title || 'Untitled'} subtitle={s.preview || undefined} onPress={() => router.push(`/song/${s.id}`)} testID={`wsong-${s.title || 'Untitled'}`} right={<Icon name="chevron-forward" size={18} color={t.textFaint} />} />)
          )}
          {ideas.length > 0 && (
            <>
              <Text style={[label, { paddingHorizontal: space.lg, marginTop: space.lg, marginBottom: space.xs }]}>{`Ideas · ${world.ideas}`}</Text>
              {ideas.map((i) => (
                <ListItem key={i.id} icon="bulb-outline" title={i.text || 'Recorded idea'} onPress={() => router.push('/inbox')} />
              ))}
            </>
          )}
          <View style={{ height: space.lg }} />
          <ListItem icon="file-tray-stacked-outline" title={world.kind === 'open' ? 'Organise Open World' : 'Organise'} subtitle={world.kind === 'open' ? 'Inbox, collections, tags, stale drafts, promote to a world' : 'Collections, tags, stale drafts'} onPress={() => router.push(`/world/${world.id}/organise`)} testID="world-organise" />
        </View>
      )}

      {(tab === 'story' || tab === 'comics') && (
        <View style={{ padding: space.lg, gap: space.sm }}>
          <Icon name={SOON[tab].icon} size={28} color={t.preset.spaces[tab]} />
          <Text style={[{ color: t.text }, displayText(t, 22)]}>{SOON[tab].title}</Text>
          <Text style={{ color: t.textDim, fontSize: font.body }}>{SOON[tab].blurb}</Text>
          <Text style={[label, { color: t.preset.spaces[tab] }]}>Coming in the next update</Text>
          <Text style={{ color: t.textDim, fontSize: font.small }}>{`${SOON[tab].title} arrives in the next update. Your world's characters and places will be ready for it.`}</Text>
        </View>
      )}

      {tab === 'cast' && (
        <View>
          <View style={{ padding: space.lg }}>
            <Button icon="people" title="Characters & places" onPress={() => router.push(`/world/${world.id}/cast`)} testID="world-cast" style={{ alignSelf: 'stretch' }} />
          </View>
          {cast.length === 0 ? (
            <Text style={{ color: t.textFaint, fontSize: font.small, paddingHorizontal: space.lg }}>No characters or places yet.</Text>
          ) : (
            cast.map((e) => (
              <ListItem key={e.id} icon={e.kind === 'place' ? 'location-outline' : 'person-outline'} title={e.name} subtitle={e.role || undefined} onPress={() => router.push(`/world/${world.id}/cast`)} testID={`wcast-${e.name}`} />
            ))
          )}
        </View>
      )}
    </ScrollView>
  );
}
