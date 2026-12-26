/** Scraps: every line you cut, from any song. Tap one to bring it into the song you are in. */
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Scrap } from '../../core/model';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { findLine, flushSaves, useSong } from '../../store/song';
import { currentWorldId } from '../../store/world';
import { choose, toast } from '../../ui/Dialogs';
import { FONT_FAMILIES, QUIET_ITALIC } from '../../ui/fontFamilies';
import { Pressable } from '../../ui/motion';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';

export function ScrapPage() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const title = useSong((s) => s.doc?.song.title);
  const inSong = useSong((s) => !!s.doc);
  const [q, setQ] = useState('');
  const [scraps, setScraps] = useState<Scrap[] | null>(null);
  const load = useCallback(async () => {
    await flushSaves();
    setScraps(await repo.listScraps(await getDb(), q));
  }, [q]);
  useEffect(() => void load(), [load]);

  /** after the line you were last on, or onto it if it is empty; else at the end */
  const bring = async (s: Scrap) => {
    const st = useSong.getState();
    const doc = st.doc;
    if (!doc) return more(s);
    const at = st.activeLineId ? findLine(doc, st.activeLineId) : null;
    const lastPart = doc.sections[doc.sections.length - 1];
    const line = at?.line ?? lastPart.lines[lastPart.lines.length - 1];
    let id = line.id;
    if (!line.text.trim() && !line.locked) st.setLineText(line.id, s.text);
    else id = st.insertLineAfter(line.id, s.text, false)!;
    await flushSaves();
    // it is in a song again, so it is no longer a scrap
    await repo.deleteScrap(await getDb(), s.id);
    st.requestFocus(id, -1);
    router.back();
  };

  const more = async (s: Scrap) => {
    const v = await choose(
      s.text,
      [
        { label: 'Keep with loose ideas', value: 'inbox' },
        { label: 'Delete for good', value: 'delete', danger: true },
      ],
      undefined,
      true
    );
    const db = await getDb();
    if (v === 'inbox') {
      await repo.addIdea(db, 'text', s.text, null, currentWorldId());
      toast('Added to your loose ideas');
    }
    if (v === 'delete') {
      await repo.deleteScrap(db, s.id);
      void load();
    }
  };

  return (
    <View style={{ flex: 1, paddingTop: insets.top + space.md }} testID="scrap-page">
      <FlatList
        data={scraps ?? []}
        keyExtractor={(s) => s.id}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 96 }]}
        ListHeaderComponent={
          <View style={{ marginBottom: space.lg }}>
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/library'))} style={styles.back} accessibilityRole="button" testID="scraps-back">
              <Text style={{ color: t.textDim, fontSize: font.body }}>‹ Back</Text>
            </Pressable>
            <Text style={[displayText(t, 32), { fontFamily: FONT_FAMILIES.display.bold, color: t.text }]} accessibilityRole="header">
              Scraps
            </Text>
            {inSong && !!scraps?.length && <Text style={{ color: t.textDim, fontSize: font.body, marginTop: 4 }}>Tap one to bring it into {title ? `“${title}”` : 'this song'}.</Text>}
            {(!!q || (scraps?.length ?? 0) > 8) && (
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder="find a word"
                placeholderTextColor={t.textFaint}
                style={[styles.find, { color: t.text, fontFamily: QUIET_ITALIC }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
                accessibilityLabel="Find a word in your scraps"
                testID="scrap-search"
              />
            )}
          </View>
        }
        ListEmptyComponent={scraps ? <Text style={{ color: t.textDim, fontSize: font.body, lineHeight: 24 }}>{q ? 'No scrap has that in it.' : 'Nothing here yet. Swipe a line away and it is kept here.'}</Text> : undefined}
        renderItem={({ item: s, index }) => (
          <Pressable fixed onPress={() => void bring(s)} onLongPress={() => void more(s)} style={styles.item} accessibilityRole="button" accessibilityHint={inSong ? 'Tap to bring it into the song. Hold for more.' : undefined} testID={`scrap-${index}`}>
            <Text style={{ color: t.text, fontFamily: FONT_FAMILIES.display.regular, fontSize: 20, lineHeight: 28 }}>{s.text}</Text>
            <Text style={{ color: t.textDim, fontSize: font.small + 1, marginTop: 2 }}>{s.songTitle || 'Untitled'}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.xl, maxWidth: 760, width: '100%', alignSelf: 'center' },
  back: { minHeight: TAP, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: space.xl },
  find: { minHeight: TAP, fontSize: 18, padding: 0, marginTop: space.md },
  item: { paddingVertical: 14 },
});
