/** Search everything in one world: songs, story sections, beats, comic panels, characters and places. */
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb } from '../../../db/client';
import { searchWorld, type HitKind, type SearchHit } from '../../../db/search';
import { useWorld } from '../../../features/worlds/useWorld';
import { Field, IconButton, ListItem, Row, pageStyle, type IconName } from '../../../ui/kit';
import { font, space, TAP, useTheme } from '../../../ui/theme';

const ICON: Record<HitKind, IconName> = { song: 'musical-notes-outline', section: 'document-text-outline', beat: 'flag-outline', panel: 'grid-outline', cast: 'person-outline' };

export default function WorldSearch() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { world } = useWorld(id);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  useEffect(() => {
    let live = true;
    const h = setTimeout(() => {
      void getDb()
        .then((db) => searchWorld(db, id, q))
        .then((r) => live && setHits(q.trim() ? r : null));
    }, 180);
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [q, id]);
  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="search-page">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs, gap: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/world/${id}`))} testID="search-back" />
        <View style={{ flex: 1, paddingRight: space.sm }}>
          <Field value={q} onChangeText={setQ} autoFocus placeholder={`Search ${world?.name ?? 'this world'}`} accessibilityLabel="Search this world" testID="world-search-input" returnKeyType="search" />
        </View>
      </Row>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: space.xxl + insets.bottom, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
        {hits === null && <Text style={{ color: t.textFaint, fontSize: font.small, padding: space.lg }}>Songs, story sections, beats, comic panels, characters and places in this world.</Text>}
        {hits?.length === 0 && <Text style={{ color: t.textDim, fontSize: font.body, padding: space.lg }} testID="search-none">{`Nothing in this world matches “${q.trim()}”.`}</Text>}
        {(hits ?? []).map((h, i) => (
          <ListItem key={`${h.route}-${i}`} icon={ICON[h.kind]} title={h.title} subtitle={[h.note, h.snippet].filter(Boolean).join(' · ')} onPress={() => router.push(h.route as never)} testID={`hit-${h.kind}-${h.title}`} />
        ))}
      </ScrollView>
    </View>
  );
}
