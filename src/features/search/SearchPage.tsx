/** One search: what you've written, in this world or all of them, and what Learn teaches. */
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { searchLearn } from '../../core/studio/searchLearn';
import { getDb } from '../../db/client';
import { searchWorld, type HitKind, type SearchHit } from '../../db/search';
import { listWorlds } from '../../db/worlds';
import { Field, IconButton, ListItem, pageStyle, Row, SectionTitle, Segmented, type IconName } from '../../ui/kit';
import { font, space, TAP, useTheme } from '../../ui/theme';
import { useWorld } from '../worlds/useWorld';

const ICON: Record<HitKind, IconName> = { song: 'musical-notes-outline', section: 'document-text-outline', beat: 'flag-outline', panel: 'grid-outline', cast: 'person-outline' };

export function SearchPage({ worldId }: { worldId?: string }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { world } = useWorld(worldId ?? '');
  const [here, setHere] = useState(!!worldId);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const learn = useMemo(() => (here ? [] : searchLearn(q)), [q, here]);
  useEffect(() => {
    let live = true;
    const find = async () => {
      if (!q.trim()) return null;
      const db = await getDb();
      if (here) return searchWorld(db, worldId!, q);
      const worlds = await listWorlds(db);
      const all = await Promise.all(worlds.map(async (w) => (await searchWorld(db, w.id, q)).map((h) => ({ ...h, note: `${w.name} · ${h.note}` }))));
      return all.flat().slice(0, 100);
    };
    const h = setTimeout(() => void find().then((r) => live && setHits(r)), 180);
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [q, here, worldId]);
  const nothing = hits?.length === 0 && !learn.length;
  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="search-page">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs, gap: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(worldId ? `/world/${worldId}` : '/worlds'))} testID="search-back" />
        <View style={{ flex: 1, paddingRight: space.sm }}>
          <Field value={q} onChangeText={setQ} autoFocus placeholder={here ? `Search ${world?.name ?? 'this world'}` : 'Search everything'} accessibilityLabel="Search" testID="world-search-input" returnKeyType="search" />
        </View>
      </Row>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: space.xxl + insets.bottom, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
        {worldId && (
          <View style={{ paddingHorizontal: space.lg }}>
            <Segmented
              value={here ? 'here' : 'all'}
              onChange={(v) => setHere(v === 'here')}
              options={[
                { value: 'here', label: world?.name ?? 'This world' },
                { value: 'all', label: 'Everything' },
              ]}
              testID="search-where"
            />
          </View>
        )}
        {!q.trim() && <ListItem icon="mic-outline" title="Hum it instead" subtitle="Hum a tune and find the song or recording it’s in" onPress={() => router.push('/hum')} testID="search-hum" />}
        {hits === null && <Text style={{ color: t.textDim, fontSize: font.body, padding: space.lg }}>{`Songs, story sections, beats, comic panels, characters and places${here ? ' in this world' : ' in every world, plus lessons and musical terms'}.`}</Text>}
        {nothing && (
          <Text style={{ color: t.textDim, fontSize: font.body, padding: space.lg }} testID="search-none">
            {here ? `Nothing in this world matches “${q.trim()}”.` : `Nothing matches “${q.trim()}”. Try a single word.`}
          </Text>
        )}
        {(hits ?? []).map((h, i) => (
          <ListItem key={`${h.route}-${i}`} icon={ICON[h.kind]} title={h.title} subtitle={[h.note, h.snippet].filter(Boolean).join(' · ')} onPress={() => router.push(h.route as never)} testID={`hit-${h.kind}-${h.title}`} />
        ))}
        {learn.length > 0 && (
          <View style={{ paddingHorizontal: space.lg }}>
            <SectionTitle>Learn</SectionTitle>
          </View>
        )}
        {learn.map((h) => (
          <ListItem key={h.kind + h.title} icon={h.kind === 'lesson' ? 'school-outline' : 'book-outline'} title={h.title} subtitle={h.note} onPress={() => router.push(h.route as never)} testID={`hit-${h.kind}-${h.title}`} />
        ))}
      </ScrollView>
    </View>
  );
}
