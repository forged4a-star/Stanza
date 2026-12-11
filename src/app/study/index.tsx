/**
 * The Study shelf: songs by other people, pasted in to learn how they work.
 * Kept apart from your own songs. Across two or more, it shows what they share.
 */
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { analyzeStudy, compareStudies } from '../../core/study/analyze';
import { getDb } from '../../db/client';
import { deleteStudy, listStudies, restoreStudy, type StudySummary } from '../../db/studies';
import { choose, toast } from '../../ui/Dialogs';
import { Button, Chip, Empty, IconButton, ListItem, Row, cardStyle, pageStyle } from '../../ui/kit';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';

export default function StudyShelf() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<StudySummary[] | null>(null);
  const load = useCallback(async () => setItems(await listStudies(await getDb())), []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  const shelf = useMemo(() => (items && items.length >= 2 ? compareStudies(items.map((s) => analyzeStudy(s.text))) : null), [items]);

  const menu = async (s: StudySummary) => {
    const pick = await choose(s.title, [
      { label: 'Edit title, artist or lyrics', value: 'edit' },
      { label: 'Remove from shelf', value: 'delete', danger: true },
    ]);
    if (pick === 'edit') router.push(`/study/edit?id=${s.id}`);
    else if (pick === 'delete') {
      await deleteStudy(await getDb(), s.id);
      toast(`Removed ${s.title}`, { label: 'Undo', run: () => void getDb().then((d) => restoreStudy(d, s.id)).then(load) });
      void load();
    }
  };

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="study-page">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/worlds'))} testID="study-back" />
        <View style={{ flex: 1 }}>
          <Text style={[{ color: t.text }, displayText(t, font.title + 2)]} accessibilityRole="header">
            Study shelf
          </Text>
          <Text style={{ color: t.textDim, fontSize: font.small }}>Learn from other people's songs</Text>
        </View>
        <Button compact kind="primary" icon="add" title="Paste a song" onPress={() => router.push('/study/edit')} testID="study-add" />
      </Row>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl + insets.bottom, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
        {items && items.length === 0 && (
          <Empty
            icon="school-outline"
            title="Nothing on the shelf yet"
            hint="Paste the lyrics of a song you admire. Stanza shows its structure, hook, rhyme schemes, themes, and where the pressure builds and lets go. These songs stay here, apart from yours, and on this device."
          />
        )}
        {shelf && (
          <View style={[cardStyle(t, { padded: true }), { gap: space.xs }]} testID="shelf-compare">
            <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700' }}>{`Across ${shelf.songs} songs`}</Text>
            {shelf.notes.map((n) => (
              <Text key={n} style={{ color: t.textDim, fontSize: font.small }}>
                {n}
              </Text>
            ))}
            {shelf.sharedThemes.length > 0 && (
              <Row style={{ flexWrap: 'wrap', gap: space.xs, marginTop: 4 }}>
                {shelf.sharedThemes.slice(0, 6).map((th) => (
                  <Chip key={th.id} label={`${th.name} · ${th.songs}`} testID={`shared-${th.id}`} />
                ))}
              </Row>
            )}
          </View>
        )}
        <View>
          {(items ?? []).map((s) => (
            <ListItem
              key={s.id}
              icon="school-outline"
              title={s.title}
              subtitle={[s.artist, `${s.lines} line${s.lines === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
              onPress={() => router.push(`/study/${s.id}`)}
              onLongPress={() => void menu(s)}
              testID={`study-${s.title}`}
              right={<IconButton icon="ellipsis-horizontal" label={`More for ${s.title}`} onPress={() => void menu(s)} testID={`study-menu-${s.title}`} />}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
