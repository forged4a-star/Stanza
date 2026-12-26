/** Behind the title: a few words you reach for often, and the rest one tap further. */
import { useEffect, useState } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONT_FAMILIES, QUIET_ITALIC } from '../../ui/fontFamilies';
import { Pressable, Rise } from '../../ui/motion';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';

export type BehindId = 'coach' | 'scraps' | 'versions' | 'saved' | 'takes' | 'music' | 'shape' | 'words' | 'import' | 'export' | 'song' | 'look' | 'piano' | 'inbox' | 'cards' | 'replay' | 'sheet' | 'comments' | 'library' | 'old';

/** the few you reach for while writing */
const MAIN: { id: BehindId; title: string; hint: string }[] = [
  { id: 'takes', title: 'Takes', hint: 'Every recording of this song' },
  { id: 'music', title: 'Chords and melody', hint: 'Play, strum, capo, tuner, band' },
  { id: 'coach', title: 'Take to coach', hint: 'One note at a time on the whole song' },
  { id: 'words', title: 'Rhymes and meanings', hint: 'For the word you were last on' },
  { id: 'scraps', title: 'Scraps', hint: 'Every line you cut, from any song' },
  { id: 'versions', title: 'Older drafts', hint: 'Look back, bring back a line or all of it' },
];
/** the rest, one tap further */
const REST: { name: string; items: { id: BehindId; title: string }[] }[] = [
  { name: 'this song', items: [{ id: 'song', title: 'About it' }, { id: 'shape', title: 'Shape' }, { id: 'sheet', title: 'Chord sheet' }, { id: 'saved', title: 'Name this version' }, { id: 'replay', title: 'Replay the writing' }] },
  { name: 'ideas', items: [{ id: 'piano', title: 'Piano' }, { id: 'inbox', title: 'Loose ideas' }, { id: 'cards', title: 'Writing rules' }, { id: 'import', title: 'Paste words in' }] },
  { name: 'other people', items: [{ id: 'export', title: 'Send it out' }, { id: 'comments', title: 'Co-writers' }] },
  { name: 'the app', items: [{ id: 'library', title: 'All songs' }, { id: 'look', title: 'Text and colors' }, { id: 'old', title: 'Old writing screen' }] },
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
              <Text style={{ color: t.textDim, fontFamily: QUIET_ITALIC, fontSize: 16, lineHeight: 24 }} accessibilityRole="header">
                {g.name}
              </Text>
              <View style={styles.words}>
                {g.items.map((x) => (
                  <Pressable key={x.id} onPress={() => onPick(x.id)} style={styles.word} accessibilityRole="button" testID={`behind-${x.id}`}>
                    <Text style={[displayText(t, 19), serif]}>{x.title}</Text>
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
            {MAIN.map((x) => (
              <Pressable key={x.id} onPress={() => onPick(x.id)} style={styles.item} accessibilityRole="button" accessibilityLabel={x.title} accessibilityHint={x.hint} testID={`behind-${x.id}`}>
                <Text style={[displayText(t, 24), serif]}>{x.title}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setRest(true)} style={styles.item} accessibilityRole="button" testID="behind-rest">
              <Text style={{ color: t.textDim, fontFamily: QUIET_ITALIC, fontSize: 19, lineHeight: 28 }}>everything else</Text>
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
  item: { minHeight: 72, justifyContent: 'center' },
  group: { marginTop: space.xl },
  words: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 28 },
  word: { minHeight: 52, justifyContent: 'center' },
});
