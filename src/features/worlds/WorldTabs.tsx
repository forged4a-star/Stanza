/**
 * The world home in the tab layouts: the world's poster, then edge-to-edge
 * tabs for Songs, Story, Comics and Cast. Songs lists this world's songs and
 * ideas and opens the Songs workspace; Story and Comics list their work.
 */
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { countsLabel } from '../../core/worlds/format';
import type { Space } from '../../core/worlds/resolve';
import { getDb } from '../../db/client';
import { listIdeas, listSongs, type SongListItem } from '../../db/repo';
import { listEntities, type WorldEntity, type WorldSummary } from '../../db/worlds';
import { createComic, listComics, type ComicSummary } from '../../db/comics';
import { createStory, listStories, type StorySummary } from '../../db/stories';
import { askText } from '../../ui/Dialogs';
import { Button, Icon, ListItem } from '../../ui/kit';
import { displayText, font, space, useTheme, type Theme } from '../../ui/theme';
import { Poster } from './Poster';

type Tab = Space | 'cast';

const TABS: { id: Tab; title: string; testID: string; ready: boolean }[] = [
  { id: 'songs', title: 'Songs', testID: 'wtab-songs', ready: true },
  { id: 'story', title: 'Story', testID: 'space-story', ready: true },
  { id: 'comics', title: 'Comics', testID: 'space-comics', ready: true },
  { id: 'cast', title: 'Cast', testID: 'wtab-cast', ready: true },
];

export const labelStyle = (t: Theme) => ({ color: t.textDim, fontSize: font.tiny + 1, letterSpacing: 1.2, textTransform: 'uppercase' as const, ...(t.preset.labelFont ? { fontFamily: t.preset.labelFont } : { fontWeight: '700' as const }) });

export function WorldTabs({ world, onOpenSongs }: { world: WorldSummary; onOpenSongs: () => void }) {
  const t = useTheme();
  const [tab, setTab] = useState<Tab>('songs');
  const [songs, setSongs] = useState<SongListItem[]>([]);
  const [ideas, setIdeas] = useState<{ id: string; text: string }[]>([]);
  const [cast, setCast] = useState<WorldEntity[]>([]);
  const [comics, setComics] = useState<ComicSummary[]>([]);
  const [stories, setStories] = useState<StorySummary[]>([]);
  const load = useCallback(async () => {
    const db = await getDb();
    setSongs((await listSongs(db, { world: world.id, sort: 'updated' })).slice(0, 30));
    setIdeas((await listIdeas(db, false, world.id)).slice(0, 8));
    setCast(await listEntities(db, world.id));
    setComics(await listComics(db, world.id));
    setStories(await listStories(db, world.id));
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

      {tab === 'comics' && (
        <View>
          <View style={{ padding: space.lg, gap: space.sm }}>
            <Button
              kind="primary"
              icon="add"
              title="New comic"
              onPress={async () => {
                const title = await askText('New comic', '', { placeholder: 'e.g. This is Soap #1', ok: 'Create' });
                if (title === null) return;
                const c = await createComic(await getDb(), { world: world.id, title });
                router.push(`/comic/${c.id}`);
              }}
              testID="new-comic"
              style={{ alignSelf: 'stretch' }}
            />
            <Text style={{ color: t.textDim, fontSize: font.small }}>Pages of numbered panels: what is drawn, dialogue, captions, SFX. Attach your own art to any panel or page.</Text>
          </View>
          <Text style={[label, { paddingHorizontal: space.lg, marginBottom: space.xs }]}>{`Comics · ${comics.length}`}</Text>
          {comics.map((c) => (
            <ListItem key={c.id} icon={c.manga ? 'book-outline' : 'grid-outline'} title={c.title} subtitle={`${c.pages} page${c.pages === 1 ? '' : 's'} · ${c.panels} panel${c.panels === 1 ? '' : 's'}${c.manga ? ' · Manga' : ''}`} onPress={() => router.push(`/comic/${c.id}`)} testID={`comic-${c.title}`} right={<Icon name="chevron-forward" size={18} color={t.textFaint} />} />
          ))}
          <View style={{ height: space.md }} />
          <ListItem icon="albums-outline" title="All comics" subtitle="Rename, reading order, delete" onPress={() => router.push(`/world/${world.id}/comics`)} testID="world-comics" />
        </View>
      )}

      {tab === 'story' && (
        <View>
          <View style={{ padding: space.lg, gap: space.sm }}>
            <Button
              kind="primary"
              icon="add"
              title="New story"
              onPress={async () => {
                const title = await askText('New story', '', { placeholder: 'e.g. The Long Wash', ok: 'Create' });
                if (title === null) return;
                const st = await createStory(await getDb(), { world: world.id, title });
                router.push(`/story/${st.id}`);
              }}
              testID="new-story"
              style={{ alignSelf: 'stretch' }}
            />
            <Text style={{ color: t.textDim, fontSize: font.small }}>Folders, chapters and scenes in prose or outline, saved versions, and a plot map with a tension line.</Text>
          </View>
          <Text style={[label, { paddingHorizontal: space.lg, marginBottom: space.xs }]}>{`Stories · ${stories.length}`}</Text>
          {stories.map((st) => (
            <ListItem key={st.id} icon="book-outline" title={st.title} subtitle={`${st.sections} section${st.sections === 1 ? '' : 's'} · ${st.words} word${st.words === 1 ? '' : 's'}`} onPress={() => router.push(`/story/${st.id}`)} testID={`story-${st.title}`} right={<Icon name="chevron-forward" size={18} color={t.textFaint} />} />
          ))}
          <View style={{ height: space.md }} />
          <ListItem icon="albums-outline" title="All stories" subtitle="Rename, word goal, delete" onPress={() => router.push(`/world/${world.id}/stories`)} testID="world-stories" />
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
