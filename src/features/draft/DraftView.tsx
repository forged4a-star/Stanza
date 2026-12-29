/**
 * Draft mode: a clean slate. A black page, the title, and your words, with
 * no section labels, pills, chords or tab bar. Every tool sits behind one
 * "Tools" button. The words are still the song's own lines, so switching
 * back to the full view loses nothing.
 */
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from '../../ui/motion';
import { router } from 'expo-router';
import { create } from 'zustand';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SongDoc } from '../../core/model';
import { flushSaves, useSong } from '../../store/song';
import { BottomSheet } from '../../ui/BottomSheet';
import { toast } from '../../ui/Dialogs';
import { Icon, ListItem, type IconName } from '../../ui/kit';
import { font, space, TAP, useTheme } from '../../ui/theme';
import { caret } from '../editor/LyricLine';

export const DRAFT = { bg: '#000000', text: '#ececec', dim: '#8a8a8a', faint: '#4d4d4d', line: '#1c1c1c' };

export type DraftTool = 'record' | 'words' | 'sound' | 'cards' | 'import' | 'music' | 'takes' | 'shape' | 'song' | 'sections';

const TOOLS: { group: string; items: { id: DraftTool; icon: IconName; title: string; subtitle: string }[] }[] = [
  {
    group: 'Write',
    items: [
      { id: 'words', icon: 'book-outline', title: 'Words', subtitle: 'Rhymes, thesaurus and dictionary for the word you are on' },
      { id: 'sound', icon: 'color-palette-outline', title: 'Highlight sounds', subtitle: 'Rhymes, syllable counts and patterns' },
      { id: 'cards', icon: 'albums-outline', title: 'Writing prompts', subtitle: 'Write inside a rule' },
      { id: 'import', icon: 'clipboard-outline', title: 'Paste lyrics in', subtitle: 'Add text from somewhere else' },
    ],
  },
  {
    group: 'Sound',
    items: [
      { id: 'record', icon: 'mic-outline', title: 'Record a take', subtitle: 'Sing or play the bit you are on' },
      { id: 'takes', icon: 'radio-outline', title: 'Takes', subtitle: 'Recordings, the coach, the full-song take' },
      { id: 'music', icon: 'musical-notes-outline', title: 'Chords and music', subtitle: 'Chords, strums, melody, tuner, backing band' },
    ],
  },
  {
    group: 'Song',
    items: [
      { id: 'shape', icon: 'analytics-outline', title: 'Shape', subtitle: 'Structure, goals and how finished it is' },
      { id: 'song', icon: 'document-text-outline', title: 'Song', subtitle: 'Details, versions, export, lyric cards and videos' },
      { id: 'sections', icon: 'list-outline', title: 'Show sections (full view)', subtitle: 'Leave draft mode. Your words stay as they are.' },
    ],
  },
];

export function DraftView({ doc, onTool }: { doc: SongDoc; onTool: (t: DraftTool) => void }) {
  const insets = useSafeAreaInsets();
  const t = useTheme();

  const onText = (sectionId: string, text: string) => {
    if (!useSong.getState().setSectionText(sectionId, text)) toast('That line is locked. Unlock it from the full view to change it.');
  };

  /** remember which line the caret is on, so Words and Record know where you are */
  const onSelect = (sectionIndex: number, offset: number) => {
    const sec = useSong.getState().doc?.sections[sectionIndex];
    if (!sec) return;
    let off = 0;
    for (const l of sec.lines) {
      const end = off + l.text.length;
      if (offset <= end) {
        caret.lineId = l.id;
        caret.pos = offset - off;
        if (useSong.getState().activeLineId !== l.id) useSong.getState().setActiveLine(l.id);
        return;
      }
      off = end + 1;
    }
  };

  return (
    <View style={[styles.page, { paddingTop: insets.top }]} testID="draft">
      <View style={styles.top}>
        <Pressable
          onPress={async () => {
            await flushSaves();
            router.dismissTo('/home');
          }}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Home"
          testID="draft-home"
        >
          <Icon name="chevron-back" size={22} color={DRAFT.dim} />
        </Pressable>
        <TextInput
          value={doc.song.title}
          onChangeText={(v) => useSong.getState().setTitle(v)}
          placeholder="Untitled draft"
          placeholderTextColor={DRAFT.faint}
          style={[styles.title, { fontFamily: t.lyric.fontFamily }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          accessibilityLabel="Song title"
          testID="song-title"
          returnKeyType="done"
        />
        <Pressable onPress={() => onTool('record')} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Record a take" testID="draft-record">
          <Icon name="mic-outline" size={20} color={DRAFT.dim} />
        </Pressable>
        <ToolsButton onTool={onTool} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" testID="draft-page">
          {doc.sections.map((s, i) => (
            <TextInput
              key={s.id}
              value={s.lines.map((l) => l.text).join('\n')}
              onChangeText={(v) => onText(s.id, v)}
              onSelectionChange={(e) => onSelect(i, e.nativeEvent.selection.start)}
              multiline
              scrollEnabled={false}
              autoFocus={i === 0 && doc.sections.length === 1 && !s.lines.some((l) => l.text.trim())}
              placeholder={i === 0 ? 'Just write.' : undefined}
              placeholderTextColor={DRAFT.faint}
              autoCapitalize="sentences"
              style={[styles.text, { fontFamily: t.lyric.fontFamily, fontSize: t.lyric.fontSize, lineHeight: t.lyric.lineHeight }, i > 0 && styles.gap, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
              accessibilityLabel={doc.sections.length > 1 ? `Draft text, part ${i + 1}` : 'Draft text'}
              testID={`draft-text-${i}`}
            />
          ))}
          <View style={{ height: 240 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function ToolsButton({ onTool }: { onTool: (t: DraftTool) => void }) {
  const open = useDraftTools((s) => s.open);
  return (
    <>
      <Pressable onPress={() => useDraftTools.setState({ open: true })} style={[styles.toolsBtn]} accessibilityRole="button" accessibilityLabel="Tools" testID="draft-tools">
        <Icon name="apps-outline" size={17} color={DRAFT.text} />
        <Text style={{ color: DRAFT.text, fontSize: font.small, fontWeight: '600' }}>Tools</Text>
      </Pressable>
      <BottomSheet visible={open} onClose={() => useDraftTools.setState({ open: false })} title="Tools" height={0.82} testID="draft-tools-sheet">
        <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }}>
          {TOOLS.map((g) => (
            <View key={g.group}>
              <Text style={styles.group}>{g.group.toUpperCase()}</Text>
              {g.items.map((it) => (
                <ListItem
                  key={it.id}
                  icon={it.icon}
                  title={it.title}
                  subtitle={it.subtitle}
                  onPress={() => {
                    useDraftTools.setState({ open: false });
                    onTool(it.id);
                  }}
                  testID={`draft-tool-${it.id}`}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      </BottomSheet>
    </>
  );
}

export const useDraftTools = create<{ open: boolean }>(() => ({ open: false }));

/** shown over Music, Takes, Shape or Song when they were opened from a draft */
export function BackToDraft({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable onPress={onBack} style={[styles.back, { paddingTop: insets.top }]} accessibilityRole="button" accessibilityLabel="Back to the draft" testID="back-to-draft">
      <Icon name="chevron-back" size={18} color={DRAFT.text} />
      <Text style={{ color: DRAFT.text, fontWeight: '600' }}>Back to the draft</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: DRAFT.bg },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs, minHeight: TAP + 4 },
  iconBtn: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, minWidth: 0, color: DRAFT.text, fontSize: 18, paddingHorizontal: space.xs, minHeight: TAP },
  toolsBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md, height: 36, borderRadius: 18, borderWidth: 1, borderColor: '#333', marginRight: space.xs },
  body: { paddingHorizontal: space.lg, paddingTop: space.lg, maxWidth: 760, width: '100%', alignSelf: 'center' },
  text: { color: DRAFT.text, padding: 0, textAlignVertical: 'top', minHeight: 200 },
  gap: { marginTop: space.lg, minHeight: 0 },
  group: { color: '#888', fontSize: font.small, fontWeight: '700', marginTop: space.md, marginBottom: space.xs, paddingHorizontal: space.lg },
  back: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, minHeight: 44, backgroundColor: DRAFT.bg },
});
