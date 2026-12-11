/**
 * One section of a story: written as prose or as an outline (both are kept,
 * so switching loses nothing), with a live word count, a focus mode that
 * hides everything but the text, saved versions, and links to beats, songs,
 * comic pages and cast.
 */
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { wordCount } from '../../../../core/comics/script';
import { getDb } from '../../../../db/client';
import * as S from '../../../../db/stories';
import { SaveField } from '../../../../features/comics/SaveField';
import { LinksBlock } from '../../../../features/stories/LinksBlock';
import { askText, choose, confirm, toast } from '../../../../ui/Dialogs';
import { Button, Empty, IconButton, Row, Segmented, pageStyle } from '../../../../ui/kit';
import { displayText, font, space, TAP, useTheme } from '../../../../ui/theme';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const when = (at: number) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function SectionEditor() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id: storyId, node: nodeId } = useLocalSearchParams<{ id: string; node: string }>();
  const [node, setNode] = useState<S.StoryNode | null | undefined>(undefined);
  const [story, setStory] = useState<S.Story | null>(null);
  const [words, setWords] = useState(0);
  // the prose as typed, so the field comes back with it after the outline is shown
  const [text, setText] = useState('');
  const [outline, setOutline] = useState<S.OutlineItem[]>([]);
  // bumped when outline rows are added, removed or moved, so their fields start fresh
  const [shape, setShape] = useState(0);
  // bumped when the prose is replaced from outside (a restored version)
  const [proseKey, setProseKey] = useState(0);
  const [focus, setFocus] = useState(false);

  const load = useCallback(async () => {
    const db = await getDb();
    const n = await S.getNode(db, nodeId);
    setNode(n);
    setStory(await S.getStory(db, storyId));
    if (n) {
      setWords(n.words);
      setText(n.prose);
      setOutline(n.outline);
    }
  }, [nodeId, storyId]);
  useEffect(() => {
    void load();
  }, [load]);

  if (node === null)
    return (
      <View style={[pageStyle(t), { paddingTop: insets.top, justifyContent: 'center' }]} testID="section-page">
        <Empty icon="document-text-outline" title="This section is gone" hint="It may have been deleted." />
      </View>
    );
  if (!node || !story) return <View style={pageStyle(t)} testID="section-page" />;

  const save = async (patch: Parameters<typeof S.updateNode>[2]) => S.updateNode(await getDb(), node.id, patch);
  const saveOutline = (next: S.OutlineItem[], reshaped = false) => {
    setOutline(next);
    if (reshaped) setShape((s) => s + 1);
    void save({ outline: next });
  };

  const menu = async () => {
    const pick = await choose(node.title, [
      { label: 'Rename', value: 'rename' },
      { label: 'Save a version', value: 'save' },
      { label: 'Versions…', value: 'versions' },
    ]);
    if (pick === 'rename') {
      const title = await askText('Rename section', node.title, { ok: 'Rename' });
      if (title?.trim()) (await save({ title }), await load());
    } else if (pick === 'save') {
      const label = await askText('Save a version', '', { placeholder: 'e.g. Before the rewrite', ok: 'Save' });
      if (label === null) return;
      await S.saveVersion(await getDb(), node.id, label || when(Date.now()));
      toast('Version saved');
    } else if (pick === 'versions') {
      const db = await getDb();
      const vs = await S.listVersions(db, node.id);
      if (!vs.length) return toast('No saved versions yet. Use Save a version first.');
      const v = await choose('Versions', vs.map((x) => ({ label: `${x.label} · ${when(x.at)} · ${plural(wordCount(x.prose), 'word')}`, value: x.id })));
      if (!v) return;
      if (!(await confirm('Restore this version?', 'What is there now is saved as a version first, so nothing is lost.', 'Restore'))) return;
      await S.restoreVersion(db, v);
      await load();
      setProseKey((k) => k + 1);
      setShape((s) => s + 1);
      toast('Version restored');
    }
  };

  const pointMenu = async (i: number) => {
    const o = outline[i];
    const pick = await choose(`Point ${i + 1}`, [
      { label: 'Add a point after', value: 'add' },
      ...(o.depth < 4 ? [{ label: 'Indent', value: 'in' }] : []),
      ...(o.depth > 0 ? [{ label: 'Outdent', value: 'out' }] : []),
      ...(i > 0 ? [{ label: 'Move up', value: 'up' }] : []),
      ...(i < outline.length - 1 ? [{ label: 'Move down', value: 'down' }] : []),
      { label: 'Delete point', value: 'delete', danger: true },
    ]);
    const next = outline.map((x) => ({ ...x }));
    if (pick === 'add') next.splice(i + 1, 0, { text: '', depth: o.depth });
    else if (pick === 'in') next[i].depth++;
    else if (pick === 'out') next[i].depth--;
    else if (pick === 'up') [next[i - 1], next[i]] = [next[i], next[i - 1]];
    else if (pick === 'down') [next[i + 1], next[i]] = [next[i], next[i + 1]];
    else if (pick === 'delete') next.splice(i, 1);
    else return;
    saveOutline(next, true);
  };

  const prose = (
    <SaveField
      key={`prose-${proseKey}`}
      value={text}
      onLive={(v) => {
        setText(v);
        setWords(wordCount(v));
      }}
      onSave={(v) => void save({ prose: v })}
      multiline
      placeholder="Write here. Only you write the words; Stanza counts and keeps them."
      accessibilityLabel={`${node.title}, prose`}
      testID="section-prose"
      style={{ minHeight: focus ? 480 : 320, textAlignVertical: 'top', fontFamily: t.lyric.fontFamily, fontSize: t.lyric.fontSize - 2, lineHeight: (t.lyric.fontSize - 2) * 1.6 }}
    />
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[pageStyle(t), { paddingTop: insets.top }]} testID="section-page">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon={focus ? 'contract-outline' : 'arrow-back'} label={focus ? 'Leave focus mode' : 'Back'} onPress={() => (focus ? setFocus(false) : router.canGoBack() ? router.back() : router.replace(`/story/${storyId}`))} testID={focus ? 'focus-exit' : 'section-back'} />
        <View style={{ flex: 1 }}>
          {!focus && (
            <Text style={[{ color: t.text }, displayText(t, 20)]} numberOfLines={1} testID="section-title">
              {node.title}
            </Text>
          )}
          <Text style={{ color: t.textDim, fontSize: font.small }} testID="section-words">
            {node.mode === 'outline' ? plural(outline.length, 'point') : plural(words, 'word')}
            {!focus && ` · ${story.title}`}
          </Text>
        </View>
        {!focus && (
          <>
            <IconButton icon="expand-outline" label="Focus mode" onPress={() => setFocus(true)} testID="focus-mode" />
            <IconButton icon="ellipsis-horizontal" label="Section options" onPress={() => void menu()} testID="section-menu" />
          </>
        )}
      </Row>
      {!focus && (
        <View style={{ paddingHorizontal: t.preset.legacy ? space.lg : 0 }}>
          <Segmented<S.SectionMode>
            options={[
              { value: 'prose', label: 'Prose' },
              { value: 'outline', label: 'Outline' },
            ]}
            value={node.mode}
            onChange={(m) => {
              setNode({ ...node, mode: m });
              void save({ mode: m });
            }}
            testID="section-mode"
          />
        </View>
      )}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl + insets.bottom, gap: space.md, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        {node.mode === 'prose' ? (
          prose
        ) : (
          <View style={{ gap: space.xs }} testID="section-outline">
            {outline.length === 0 && <Text style={{ color: t.textFaint, fontSize: font.small }}>An outline is a list of points you can indent. Your prose stays as it is.</Text>}
            {outline.map((o, i) => (
              <Row key={`${shape}-${i}`} style={{ paddingLeft: o.depth * 20, alignItems: 'flex-start' }}>
                <Text style={{ color: t.textFaint, width: 16, paddingTop: 12 }}>{o.depth ? '◦' : '•'}</Text>
                <View style={{ flex: 1 }}>
                  <SaveField
                    value={o.text}
                    onSave={(v) => {
                      const next = outline.map((x, j) => (j === i ? { ...x, text: v } : x));
                      saveOutline(next);
                    }}
                    multiline
                    placeholder="A point"
                    accessibilityLabel={`Point ${i + 1}`}
                    testID={`point-${i + 1}`}
                  />
                </View>
                <IconButton icon="ellipsis-horizontal" label={`More for point ${i + 1}`} onPress={() => void pointMenu(i)} testID={`point-menu-${i + 1}`} />
              </Row>
            ))}
            <Button compact icon="add" title="Point" onPress={() => saveOutline([...outline, { text: '', depth: outline.at(-1)?.depth ?? 0 }], true)} testID="add-point" style={{ alignSelf: 'flex-start' }} />
          </View>
        )}
        {!focus && (
          <LinksBlock
            worldId={story.worldId}
            of={{ type: 'section', id: node.id }}
            types={['beat', 'song', 'comic_page', 'character', 'place']}
            title="Linked"
            hint="Link this section to the beats it plays, songs that go with it, comic pages that adapt it, or who is in it."
            testID="section-links"
          />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
