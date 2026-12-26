/**
 * The Study shelf: songs by other people, pasted in to learn how they work.
 * Kept apart from your own songs. Across two or more, it shows what they share.
 */
import { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { analyzeStudy, compareStudies } from '../../core/study/analyze';
import { getDb } from '../../db/client';
import { deleteStudy, listStudies, restoreStudy, type StudySummary } from '../../db/studies';
import { choose, toast } from '../../ui/Dialogs';
import { Button, Chip, Empty, IconButton, ListItem, Row, cardStyle } from '../../ui/kit';
import { Page } from '../../ui/Page';
import { font, space, useTheme } from '../../ui/theme';

export default function StudyShelf() {
  const t = useTheme();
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
    <Page title="Study shelf" sub="Learn from other people's songs" home="/worlds" backID="study-back" testID="study-page" right={<Button compact kind="primary" icon="add" title="Paste a song" onPress={() => router.push('/study/edit')} testID="study-add" />}>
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
        <View style={{ marginHorizontal: -space.lg }}>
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
    </Page>
  );
}
