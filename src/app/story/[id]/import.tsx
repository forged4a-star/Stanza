/**
 * Paste a manuscript written somewhere else (a notes app, an exported file) and
 * put each part into the section with the same title. Shows what will change
 * before anything is saved; every changed section keeps a "Before import"
 * version so it can be put back from its version history.
 */
import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { importSummary, planImport, type ImportRow } from '../../../core/stories/importText';
import { getDb } from '../../../db/client';
import * as S from '../../../db/stories';
import { readClipboard } from '../../../platform/clipboard';
import { toast } from '../../../ui/Dialogs';
import { Button, Field, Icon, IconButton, Row, pageStyle } from '../../../ui/kit';
import { displayText, font, space, TAP, useTheme } from '../../../ui/theme';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function describe(r: ImportRow): { icon: string; text: string } {
  switch (r.kind) {
    case 'update':
      return { icon: 'create-outline', text: `Will update · ${r.before} → ${plural(r.after, 'word')}` };
    case 'same':
      return { icon: 'checkmark', text: `No change · ${plural(r.words, 'word')}` };
    case 'empty':
      return { icon: 'remove-outline', text: 'Nothing under this title · left as it is' };
    case 'new':
      return { icon: 'add', text: `New section · ${plural(r.words, 'word')}` };
  }
}

export default function StoryImport() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [story, setStory] = useState<S.Story | null>(null);
  const [tree, setTree] = useState<S.StoryNode[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const db = await getDb();
      setStory(await S.getStory(db, id));
      setTree(await S.loadTree(db, id));
    })();
  }, [id]);

  const flat = useMemo(() => S.flatten(tree).map((f) => f.node), [tree]);
  const plan = useMemo(
    () =>
      planImport(
        text,
        flat.filter((n) => n.kind === 'section'),
        { storyTitle: story?.title, folders: flat.filter((n) => n.kind === 'folder').map((n) => n.title) }
      ),
    [text, flat, story?.title]
  );
  const changes = plan.rows.filter((r) => r.kind === 'update' || r.kind === 'new').length;
  const sectionTitles = flat.filter((n) => n.kind === 'section').map((n) => n.title);

  const run = async () => {
    setBusy(true);
    try {
      const db = await getDb();
      const done = await S.applyImport(db, id, plan);
      const bits = [done.updated ? `Updated ${plural(done.updated, 'section')}` : '', done.added ? `added ${plural(done.added, 'new section')}` : ''].filter(Boolean).join(', ');
      toast(`${bits[0].toUpperCase()}${bits.slice(1)}.${done.updated ? ' The old text is in each section’s versions.' : ''}`);
      router.back();
    } catch (e) {
      toast(`Could not import: ${String(e)}`);
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[pageStyle(t), { paddingTop: insets.top }]} testID="story-import-page">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="close" label="Cancel" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/story/${id}`))} testID="story-import-cancel" />
        <Text style={[{ flex: 1, color: t.text }, displayText(t, 20)]} numberOfLines={1}>
          Import text
        </Text>
        <Button compact kind="primary" icon="download-outline" title="Import" disabled={!changes || busy} onPress={() => void run()} testID="story-import-go" />
      </Row>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl + insets.bottom, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <Text style={{ color: t.textDim, fontSize: font.small, lineHeight: 19 }}>
          Paste your manuscript. Put each section's title on its own line above its text
          {sectionTitles.length ? ` (${sectionTitles.slice(0, 4).join(', ')}${sectionTitles.length > 4 ? '…' : ''})` : ''}. A line starting with # adds a new section.
        </Text>
        <View style={{ gap: 4 }}>
          <Row>
            <Text style={{ flex: 1, color: t.textDim, fontSize: font.small, fontWeight: '600' }}>Text</Text>
            {!!text && <Button compact title="Clear" onPress={() => setText('')} testID="story-import-clear" />}
            <Button
              compact
              icon="clipboard-outline"
              title="Paste"
              onPress={async () => {
                const clip = await readClipboard();
                if (clip?.trim()) setText(clip);
                else toast('The clipboard is empty. Copy the text in your notes first.');
              }}
              testID="story-import-paste"
            />
          </Row>
          <Field
            value={text}
            onChangeText={setText}
            multiline
            placeholder={'Kitchen\nThe new text for the kitchen…\n\nBathing room\nThe new text…'}
            accessibilityLabel="Text to import"
            testID="story-import-text"
            style={{ minHeight: 220, maxHeight: 420, textAlignVertical: 'top', paddingTop: space.sm }}
          />
        </View>

        {!!text.trim() && (
          <View style={{ gap: space.sm }} testID="story-import-preview">
            <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700' }}>{plan.rows.length ? importSummary(plan) : 'No section titles found'}</Text>
            {!plan.rows.length && (
              <Text style={{ color: t.textDim, fontSize: font.small, lineHeight: 19 }}>
                Put each title on its own line, exactly as it is named in the story, for example “{sectionTitles[0] ?? 'Chapter 1'}”. Nothing will change until titles are found.
              </Text>
            )}
            {plan.rows.map((r, i) => {
              const d = describe(r);
              const strong = r.kind === 'update' || r.kind === 'new';
              return (
                <View key={i} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }} testID={`import-row-${r.title}`}>
                  <Icon name={d.icon as never} size={18} color={strong ? t.accent : t.textFaint} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.text, fontSize: font.body }}>{r.title}</Text>
                    <Text style={{ color: strong ? t.textDim : t.textFaint, fontSize: font.small }}>{d.text}</Text>
                  </View>
                </View>
              );
            })}
            {plan.rows.length > 0 && plan.missing.length > 0 && (
              <Text style={{ color: t.textFaint, fontSize: font.small }} testID="story-import-missing">
                Not in the pasted text, left as they are: {plan.missing.join(', ')}.
              </Text>
            )}
            {!!plan.skipped && plan.rows.length > 0 && (
              <Text style={{ color: t.textFaint, fontSize: font.small }} numberOfLines={3} testID="story-import-skipped">
                Text before the first title is not imported: “{plan.skipped}”
              </Text>
            )}
            {changes > 0 && <Text style={{ color: t.textFaint, fontSize: font.small }}>Each section that changes keeps its old text as a “Before import” version.</Text>}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
