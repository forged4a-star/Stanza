/** Behind the title: everything else a song can do, as a plain list of words. */
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONT_FAMILIES } from '../../ui/fontFamilies';
import { Pressable, Rise } from '../../ui/motion';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';

export type BehindId = 'scraps' | 'versions' | 'takes' | 'music' | 'shape' | 'words' | 'import' | 'export' | 'song' | 'look' | 'piano' | 'inbox' | 'cards' | 'replay' | 'sheet' | 'comments' | 'library' | 'old';

const MAIN: { id: BehindId; title: string; hint: string }[] = [
  { id: 'scraps', title: 'Scraps', hint: 'Every line you cut, from any song' },
  { id: 'versions', title: 'Older drafts', hint: 'Look back, bring back a line or all of it' },
  { id: 'takes', title: 'Takes', hint: 'Every recording, the full-song take, the coach' },
  { id: 'music', title: 'Chords and melody', hint: 'Play, strum, capo, tuner, band' },
  { id: 'shape', title: 'Shape', hint: 'Feeling, energy, contrast, compare two parts' },
  { id: 'words', title: 'Rhymes and meanings', hint: 'For the word you were last on' },
  { id: 'import', title: 'Paste words in', hint: 'Sorted into parts for you to check' },
  { id: 'export', title: 'Send it out', hint: 'Copy, PDF, chord sheet, MIDI, the whole project' },
  { id: 'song', title: 'About this song', hint: 'Key, tempo, status, cards, videos, its world' },
  { id: 'look', title: 'Text and colors', hint: 'Bigger words, another typeface, backgrounds' },
];
const SMALL: { id: BehindId; title: string }[] = [
  { id: 'piano', title: 'Piano' },
  { id: 'sheet', title: 'Chord sheet' },
  { id: 'inbox', title: 'Loose ideas' },
  { id: 'cards', title: 'Write inside a rule' },
  { id: 'replay', title: 'Watch it being written' },
  { id: 'comments', title: 'Co-writers and comments' },
  { id: 'library', title: 'All songs' },
  { id: 'old', title: 'Use the old writing screen' },
];

export function Behind({ title, onTitle, onPick, onClose }: { title: string; onTitle: (v: string) => void; onPick: (id: BehindId) => void; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={[styles.page, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xxl }]} keyboardShouldPersistTaps="handled" testID="behind">
      <Pressable onPress={onClose} style={styles.back} accessibilityRole="button" testID="behind-close">
        <Text style={{ color: t.textDim, fontSize: font.body }}>Back to the words</Text>
      </Pressable>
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
      <Rise from={10}>
        {MAIN.map((x) => (
          <Pressable key={x.id} onPress={() => onPick(x.id)} style={styles.item} accessibilityRole="button" accessibilityLabel={x.title} accessibilityHint={x.hint} testID={`behind-${x.id}`}>
            <Text style={[displayText(t, 21), { fontFamily: FONT_FAMILIES.display.regular, color: t.text }]}>{x.title}</Text>
            <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>{x.hint}</Text>
          </Pressable>
        ))}
        <View style={{ height: space.lg }} />
        {SMALL.map((x) => (
          <Pressable key={x.id} onPress={() => onPick(x.id)} style={styles.small} accessibilityRole="button" testID={`behind-${x.id}`}>
            <Text style={{ color: t.textDim, fontSize: font.body }}>{x.title}</Text>
          </Pressable>
        ))}
      </Rise>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.xl, maxWidth: 760, width: '100%', alignSelf: 'center' },
  back: { minHeight: TAP, justifyContent: 'center', alignSelf: 'flex-start' },
  title: { padding: 0, minHeight: TAP, marginBottom: space.sm, width: '100%' },
  item: { minHeight: 62, justifyContent: 'center', gap: 1 },
  small: { minHeight: TAP, justifyContent: 'center' },
});
