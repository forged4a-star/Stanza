/** "more", and behind the title: the eight main tools, and everything else in order one tap further. */
import { useEffect, useState } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONT_FAMILIES, QUIET_ITALIC } from '../../ui/fontFamilies';
import { Icon, type IconName } from '../../ui/kit';
import { Pressable, Rise } from '../../ui/motion';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';

export type BehindId = 'coach' | 'scraps' | 'versions' | 'saved' | 'takes' | 'music' | 'shape' | 'words' | 'import' | 'export' | 'song' | 'look' | 'piano' | 'inbox' | 'cards' | 'replay' | 'sheet' | 'comments' | 'library' | 'old' | 'copy' | 'album' | 'parts';

type Item = { id: BehindId; title: string; hint: string; icon: IconName };
/** what a song is made with, then what you do with it */
const MAIN: Item[] = [
  { id: 'music', title: 'Chords', hint: 'Chords, melody, strumming, tuner and band', icon: 'musical-notes-outline' },
  { id: 'piano', title: 'Piano', hint: 'Play it while you look at the words', icon: 'musical-note-outline' },
  { id: 'takes', title: 'Takes', hint: 'Every recording of this song', icon: 'mic-outline' },
  { id: 'words', title: 'Rhymes', hint: 'Rhymes and meanings for the word you were last on', icon: 'book-outline' },
  { id: 'coach', title: 'Coach', hint: 'One note at a time on the whole song', icon: 'chatbubble-outline' },
  { id: 'scraps', title: 'Scraps', hint: 'Every line you cut, from any song', icon: 'cut-outline' },
  { id: 'copy', title: 'Copy lyrics', hint: 'All the words, ready to paste', icon: 'copy-outline' },
  { id: 'export', title: 'Share', hint: 'Send it as a file, a sheet, a card or a video', icon: 'share-outline' },
];
/** the rest, the most used first */
const REST: { name: string; items: { id: BehindId; title: string }[] }[] = [
  { name: 'This song', items: [{ id: 'parts', title: 'Band parts' }, { id: 'song', title: 'Details' }, { id: 'album', title: 'Album' }, { id: 'shape', title: 'Shape' }, { id: 'sheet', title: 'Chord sheet' }, { id: 'comments', title: 'Co-writers' }] },
  { name: 'Versions', items: [{ id: 'versions', title: 'Older drafts' }, { id: 'saved', title: 'Name this one' }, { id: 'replay', title: 'Replay' }] },
  { name: 'Ideas', items: [{ id: 'inbox', title: 'Loose ideas' }, { id: 'import', title: 'Paste words in' }, { id: 'cards', title: 'Writing rules' }] },
  { name: 'App', items: [{ id: 'library', title: 'All songs' }, { id: 'look', title: 'Text and colors' }, { id: 'old', title: 'Old screen' }] },
];

export function Behind({ title, onTitle, onPick, onClose }: { title: string; onTitle: (v: string) => void; onPick: (id: BehindId) => void; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [rest, setRest] = useState(false);
  useEffect(() => {
    if (!rest) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (setRest(false), true));
    return () => sub.remove();
  }, [rest]);
  const serif = { fontFamily: FONT_FAMILIES.display.regular, color: t.text };
  return (
    <ScrollView
      style={StyleSheet.absoluteFill}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + 56 }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      testID="behind"
    >
      <Pressable onPress={rest ? () => setRest(false) : onClose} style={styles.back} accessibilityRole="button" testID="behind-close">
        <Text style={{ color: t.textDim, fontSize: font.body }}>{rest ? '‹ Back' : '‹ Back to the words'}</Text>
      </Pressable>
      {rest ? (
        <Rise key="rest" from={10} style={styles.low}>
          {REST.map((g) => (
            <View key={g.name} style={styles.group}>
              <Text style={{ color: t.textDim, fontSize: font.small + 1, fontWeight: '600' }} accessibilityRole="header">
                {g.name}
              </Text>
              <View style={styles.words}>
                {g.items.map((x) => (
                  <Pressable key={x.id} onPress={() => onPick(x.id)} style={styles.word} accessibilityRole="button" testID={`behind-${x.id}`}>
                    <Text style={{ color: t.text, fontSize: 18 }}>{x.title}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </Rise>
      ) : (
        <>
          <TextInput
            value={title}
            onChangeText={onTitle}
            placeholder="Untitled"
            placeholderTextColor={t.textFaint}
            returnKeyType="done"
            style={[styles.title, displayText(t, 32), { fontFamily: FONT_FAMILIES.display.bold, color: t.text }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
            accessibilityLabel="Song title"
            testID="page-title-input"
          />
          <Rise key="main" from={10} style={styles.low}>
            <View style={styles.words}>
              {MAIN.map((x) => (
                <Pressable key={x.id} onPress={() => onPick(x.id)} style={styles.item} accessibilityRole="button" accessibilityLabel={x.title} accessibilityHint={x.hint} testID={`behind-${x.id}`}>
                  <Icon name={x.icon} size={21} color={t.accent} />
                  <Text style={[displayText(t, 21), serif, { flexShrink: 1 }]}>{x.title}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => setRest(true)} style={styles.rest} accessibilityRole="button" testID="behind-rest">
              <Text style={{ color: t.textDim, fontFamily: QUIET_ITALIC, fontSize: 19, lineHeight: 28 }}>everything else ›</Text>
            </Pressable>
          </Rise>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // the title stays at the top; the choices sit low, where a thumb is
  page: { paddingHorizontal: space.xl, maxWidth: 760, width: '100%', alignSelf: 'center', flexGrow: 1 },
  low: { marginTop: 'auto', paddingTop: space.xl },
  back: { minHeight: TAP, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: space.xl },
  title: { padding: 0, minHeight: TAP, width: '100%' },
  item: { width: '50%', minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingRight: space.sm },
  rest: { minHeight: 64, justifyContent: 'center' },
  group: { marginTop: space.xl },
  words: { flexDirection: 'row', flexWrap: 'wrap' },
  word: { width: '50%', minHeight: 52, paddingRight: space.sm, justifyContent: 'center' },
});
