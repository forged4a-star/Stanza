/**
 * A story: the Manuscript tab (a tree of folders and sections, moved from a
 * menu) and the Plot map tab (acts as columns of beats, with the tension line
 * across the whole story). Nothing here writes story text; it stores and
 * arranges what the writer types.
 */
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { goalProgress, manuscriptHtml, manuscriptMarkdown, manuscriptText, tensionPoints } from '../../../core/stories/manuscript';
import { BEAT_LABEL, TEMPLATES } from '../../../core/stories/templates';
import { getDb } from '../../../db/client';
import * as S from '../../../db/stories';
import { shareFile, sharePdf } from '../../../platform/share';
import { useSettings } from '../../../store/settings';
import { askText, choose, toast } from '../../../ui/Dialogs';
import { alpha } from '../../../ui/color';
import { Button, Empty, Icon, IconButton, Row, Segmented, cardStyle, pageStyle } from '../../../ui/kit';
import { displayText, font, space, TAP, useTheme, type Theme } from '../../../ui/theme';

type Tab = 'manuscript' | 'plot';
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const fileName = (s: string) => s.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'story';
const ROLES = ['Chapter', 'Scene', 'Prologue', 'Interlude', 'Epilogue', 'Notes'];

export default function StoryHome() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id, tab: tabParam } = useLocalSearchParams<{ id: string; tab?: string }>();
  const [story, setStory] = useState<S.Story | null | undefined>(undefined);
  const [tree, setTree] = useState<S.StoryNode[]>([]);
  const [acts, setActs] = useState<S.Act[]>([]);
  const [tab, setTab] = useState<Tab>(tabParam === 'plot' ? 'plot' : 'manuscript');
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    const db = await getDb();
    const st = await S.getStory(db, id);
    setStory(st);
    if (!st) return;
    setTree(await S.loadTree(db, id));
    setActs(await S.loadPlot(db, id));
    const set = useSettings.getState();
    if (set.lastSpace !== 'story' || set.world !== st.worldId) set.set({ lastSpace: 'story', world: st.worldId });
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  const act = async (fn: (db: Awaited<ReturnType<typeof getDb>>) => Promise<unknown>) => {
    await fn(await getDb());
    await load();
  };

  const flat = useMemo(() => S.flatten(tree), [tree]);
  const words = flat.reduce((n, f) => n + (f.node.kind === 'section' ? f.node.words : 0), 0);
  const sections = flat.filter((f) => f.node.kind === 'section').length;
  const folders = flat.filter((f) => f.node.kind === 'folder');

  if (story === null)
    return (
      <View style={[pageStyle(t), { paddingTop: insets.top, justifyContent: 'center' }]} testID="story-page">
        <Empty icon="book-outline" title="This story is gone" hint="It may have been deleted." />
      </View>
    );
  if (!story) return <View style={pageStyle(t)} testID="story-page" />;

  const exportIt = async () => {
    const kind = await choose('Export manuscript', [
      { label: 'Plain text', value: 'txt' },
      { label: 'Markdown', value: 'md' },
      { label: 'Printable PDF', value: 'pdf' },
    ]);
    if (!kind) return;
    const base = fileName(story.title);
    try {
      if (kind === 'txt') await shareFile(`${base}.txt`, 'text/plain', manuscriptText(story.title, tree));
      else if (kind === 'md') await shareFile(`${base}.md`, 'text/markdown', manuscriptMarkdown(story.title, tree));
      else await sharePdf(manuscriptHtml(story.title, tree), `${base}.pdf`);
    } catch (e) {
      toast(`Could not export: ${String(e)}`);
    }
  };

  const storyMenu = async () => {
    const pick = await choose(story.title, [
      { label: 'Rename', value: 'rename' },
      { label: story.goalWords ? `Word goal (${story.goalWords})` : 'Set a word goal', value: 'goal' },
      { label: 'Import text…', value: 'import' },
      { label: 'Export…', value: 'export' },
    ]);
    if (pick === 'import') router.push(`/story/${id}/import`);
    else if (pick === 'rename') {
      const title = await askText('Rename story', story.title, { ok: 'Rename' });
      if (title?.trim()) await act((db) => S.updateStory(db, id, { title }));
    } else if (pick === 'goal') {
      const g = await askText('Word goal', story.goalWords ? String(story.goalWords) : '', { placeholder: 'e.g. 50000 (0 for none)', ok: 'Set' });
      if (g !== null) await act((db) => S.updateStory(db, id, { goalWords: Number(g.replace(/\D/g, '')) || 0 }));
    } else if (pick === 'export') await exportIt();
  };

  const add = async (kind: S.NodeKind, parentId: string | null = null) => {
    const title = await askText(kind === 'folder' ? 'New folder' : 'New section', '', { placeholder: kind === 'folder' ? 'e.g. Part one' : 'e.g. Chapter 1', ok: 'Add' });
    if (title === null) return;
    const db = await getDb();
    const n = await S.addNode(db, id, { kind, title, parentId, role: kind === 'section' && /^chapter/i.test(title.trim()) ? 'Chapter' : '' });
    if (parentId) setClosed((c) => ({ ...c, [parentId]: false }));
    await load();
    if (kind === 'section') router.push(`/story/${id}/section/${n.id}`);
  };

  const nodeMenu = async (n: S.StoryNode, siblings: S.StoryNode[]) => {
    const i = siblings.findIndex((x) => x.id === n.id);
    const targets = folders.filter((f) => f.node.id !== n.id && f.node.id !== n.parentId);
    const pick = await choose(n.title, [
      ...(n.kind === 'folder' ? [{ label: 'Add a section inside', value: 'add-in' }, { label: 'Add a folder inside', value: 'add-folder-in' }] : []),
      { label: 'Rename', value: 'rename' },
      ...(n.kind === 'section' ? [{ label: n.role ? `Label: ${n.role}` : 'Label as chapter, scene…', value: 'role' }] : []),
      ...(i > 0 ? [{ label: 'Move up', value: 'up' }] : []),
      ...(i < siblings.length - 1 ? [{ label: 'Move down', value: 'down' }] : []),
      ...(targets.length ? [{ label: 'Move into a folder…', value: 'into' }] : []),
      ...(n.parentId ? [{ label: 'Move out of this folder', value: 'out' }] : []),
      { label: n.kind === 'folder' ? 'Delete folder and what is in it' : 'Delete', value: 'delete', danger: true },
    ]);
    if (!pick) return;
    if (pick === 'add-in') return add('section', n.id);
    if (pick === 'add-folder-in') return add('folder', n.id);
    if (pick === 'rename') {
      const title = await askText('Rename', n.title, { ok: 'Rename' });
      if (title?.trim()) await act((db) => S.updateNode(db, n.id, { title }));
    } else if (pick === 'role') {
      const r = await choose('Label', [...ROLES.map((x) => ({ label: x, value: x })), { label: 'Other…', value: '__other' }, ...(n.role ? [{ label: 'No label', value: '__none' }] : [])]);
      if (!r) return;
      const role = r === '__none' ? '' : r === '__other' ? await askText('Label', n.role, { ok: 'Set' }) : r;
      if (role !== null) await act((db) => S.updateNode(db, n.id, { role }));
    } else if (pick === 'up') await act((db) => S.moveNode(db, n.id, -1));
    else if (pick === 'down') await act((db) => S.moveNode(db, n.id, 1));
    else if (pick === 'into') {
      const f = await choose('Move into', targets.map((x) => ({ label: `${'  '.repeat(x.depth)}${x.node.title}`, value: x.node.id })));
      if (!f) return;
      const ok = await S.moveInto(await getDb(), n.id, f);
      if (!ok) toast('A folder cannot go inside itself.');
      setClosed((c) => ({ ...c, [f]: false }));
      await load();
    } else if (pick === 'out') await act((db) => S.moveOut(db, n.id));
    else if (pick === 'delete') {
      await act((db) => S.deleteNode(db, n.id));
      toast(`Deleted ${n.title}`, { label: 'Undo', run: () => void act((db) => S.restoreNode(db, n.id)) });
    }
  };

  const goal = story.goalWords;
  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="story-page">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/world/${story.worldId}/stories`))} testID="story-back" />
        <Pressable style={{ flex: 1 }} onPress={() => void storyMenu()} accessibilityRole="button" accessibilityLabel={`${story.title}. Story options`}>
          <Text style={[{ color: t.text }, displayText(t, 20)]} numberOfLines={1} testID="story-title">
            {story.title}
          </Text>
          <Text style={{ color: t.textDim, fontSize: font.small }} testID="story-counts">{`${plural(sections, 'section')} · ${plural(words, 'word')}${goal ? ` of ${goal}` : ''}`}</Text>
        </Pressable>
        <IconButton icon="share-outline" label="Export" onPress={() => void exportIt()} testID="story-export" />
        <IconButton icon="ellipsis-horizontal" label="Story options" onPress={() => void storyMenu()} testID="story-menu" />
      </Row>
      {goal > 0 && (
        <View style={{ height: 4, backgroundColor: t.surface2, marginHorizontal: space.lg, borderRadius: 2, overflow: 'hidden' }} accessibilityLabel={`${Math.round(goalProgress(words, goal) * 100)} percent of the word goal`} testID="story-goal">
          <View style={{ height: 4, width: `${goalProgress(words, goal) * 100}%`, backgroundColor: t.preset.spaces.story }} />
        </View>
      )}
      <View style={{ paddingHorizontal: t.preset.legacy ? space.lg : 0, paddingTop: space.sm }}>
        <Segmented<Tab> options={[{ value: 'manuscript', label: 'Manuscript' }, { value: 'plot', label: 'Plot map' }]} value={tab} onChange={setTab} testID="story-tabs" />
      </View>

      {tab === 'manuscript' ? (
        <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl + insets.bottom, gap: 2, maxWidth: 900, width: '100%', alignSelf: 'center' }} testID="manuscript">
          {tree.length === 0 && <Empty icon="document-text-outline" title="An empty manuscript" hint="Add sections for chapters or scenes, and folders to group them into parts. Each section can be prose or an outline." />}
          <Tree t={t} nodes={tree} depth={0} closed={closed} toggle={(fid) => setClosed((c) => ({ ...c, [fid]: !c[fid] }))} onOpen={(n) => router.push(`/story/${id}/section/${n.id}`)} onMenu={nodeMenu} />
          <Row style={{ gap: space.sm, marginTop: space.lg, flexWrap: 'wrap' }}>
            <Button kind="primary" icon="add" title="Section" onPress={() => void add('section')} testID="add-section" />
            <Button icon="folder-outline" title="Folder" onPress={() => void add('folder')} testID="add-folder" />
          </Row>
        </ScrollView>
      ) : (
        <PlotMap t={t} storyId={id} acts={acts} act={act} />
      )}
    </View>
  );
}

function Tree({
  t,
  nodes,
  depth,
  closed,
  toggle,
  onOpen,
  onMenu,
}: {
  t: Theme;
  nodes: S.StoryNode[];
  depth: number;
  closed: Record<string, boolean>;
  toggle: (id: string) => void;
  onOpen: (n: S.StoryNode) => void;
  onMenu: (n: S.StoryNode, siblings: S.StoryNode[]) => void;
}) {
  return (
    <>
      {nodes.map((n) => {
        const folder = n.kind === 'folder';
        const isClosed = !!closed[n.id];
        const sub = folder ? `${plural(S.flatten(n.children).filter((f) => f.node.kind === 'section').length, 'section')}` : [n.role, n.mode === 'outline' ? `outline · ${plural(n.outline.length, 'point')}` : plural(n.words, 'word')].filter(Boolean).join(' · ');
        return (
          <View key={n.id}>
            <Pressable
              onPress={() => (folder ? toggle(n.id) : onOpen(n))}
              onLongPress={() => onMenu(n, nodes)}
              accessibilityRole="button"
              accessibilityLabel={`${n.title}${folder ? (isClosed ? ', folder, closed' : ', folder') : ''}`}
              testID={`node-${n.title}`}
              style={({ pressed }) => [
                { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: TAP + 4, paddingLeft: depth * 18, borderBottomWidth: t.preset.legacy ? 0 : t.preset.line, borderBottomColor: alpha(t.border, 0.6) },
                pressed && { backgroundColor: alpha(t.accent, 0.08) },
              ]}
            >
              <Icon name={folder ? (isClosed ? 'folder-outline' : 'folder-open-outline') : n.mode === 'outline' ? 'list-outline' : 'document-text-outline'} size={20} color={folder ? t.preset.spaces.story : t.textDim} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontSize: font.body, fontWeight: folder ? '700' : '400' }} numberOfLines={1}>
                  {n.title}
                </Text>
                <Text style={{ color: t.textFaint, fontSize: font.small }} numberOfLines={1}>
                  {sub}
                </Text>
              </View>
              <IconButton icon="ellipsis-horizontal" label={`More for ${n.title}`} onPress={() => onMenu(n, nodes)} testID={`node-menu-${n.title}`} />
            </Pressable>
            {folder && !isClosed && <Tree t={t} nodes={n.children} depth={depth + 1} closed={closed} toggle={toggle} onOpen={onOpen} onMenu={onMenu} />}
          </View>
        );
      })}
    </>
  );
}

function PlotMap({ t, storyId, acts, act }: { t: Theme; storyId: string; acts: S.Act[]; act: (fn: (db: Awaited<ReturnType<typeof getDb>>) => Promise<unknown>) => Promise<void> }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pts = tensionPoints(acts);
  const W = Math.min(900, width) - space.lg * 2;
  const H = 96;
  const colour = t.preset.spaces.story;

  if (acts.length === 0)
    return (
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.sm, paddingBottom: space.xxl + insets.bottom, maxWidth: 900, width: '100%', alignSelf: 'center' }} testID="plot-map">
        <Text style={[{ color: t.text }, displayText(t, 20)]}>Pick a shape to start from</Text>
        <Text style={{ color: t.textDim, fontSize: font.small, marginBottom: space.sm }}>A template adds empty acts and structural beats. You name and fill them; you can change everything after.</Text>
        {TEMPLATES.map((tp) => (
          <Pressable key={tp.id} onPress={() => void act((db) => S.applyTemplate(db, storyId, tp.id))} accessibilityRole="button" accessibilityLabel={`${tp.name}. ${tp.blurb}`} testID={`template-${tp.id}`} style={({ pressed }) => [cardStyle(t, { padded: true }), pressed && { opacity: 0.85 }]}>
            <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700' }}>{tp.name}</Text>
            <Text style={{ color: t.textDim, fontSize: font.small }}>{tp.blurb}</Text>
            {tp.acts.length > 1 && <Text style={{ color: t.textFaint, fontSize: font.small, marginTop: 2 }}>{tp.acts.map((a) => a.title).join(' → ')}</Text>}
          </Pressable>
        ))}
      </ScrollView>
    );

  const actMenu = async (a: S.Act, i: number) => {
    const pick = await choose(a.title, [
      { label: 'Rename', value: 'rename' },
      ...(i > 0 ? [{ label: 'Move earlier', value: 'left' }] : []),
      ...(i < acts.length - 1 ? [{ label: 'Move later', value: 'right' }] : []),
      { label: 'Delete act and its beats', value: 'delete', danger: true },
    ]);
    if (pick === 'rename') {
      const title = await askText('Rename act', a.title, { ok: 'Rename' });
      if (title?.trim()) await act((db) => S.renameAct(db, a.id, title));
    } else if (pick === 'left') await act((db) => S.moveAct(db, a.id, -1));
    else if (pick === 'right') await act((db) => S.moveAct(db, a.id, 1));
    else if (pick === 'delete') {
      await act((db) => S.deleteAct(db, a.id));
      toast(`Deleted ${a.title}`, { label: 'Undo', run: () => void act((db) => S.restoreAct(db, a.id)) });
    }
  };
  const addBeat = async (a: S.Act) => {
    const title = await askText('New beat', '', { placeholder: 'e.g. The sock goes missing', ok: 'Add' });
    if (title === null) return;
    const db = await getDb();
    const b = await S.addBeat(db, a.id, { title });
    router.push(`/story/${storyId}/beat/${b.id}`);
  };

  const pad = 10;
  const xy = (p: { x: number; y: number }) => ({ x: pad + p.x * (W - pad * 2), y: pad + (1 - p.y) * (H - pad * 2) });
  return (
    <ScrollView contentContainerStyle={{ paddingVertical: space.lg, paddingBottom: space.xxl + insets.bottom, maxWidth: 900, width: '100%', alignSelf: 'center' }} testID="plot-map">
      <View style={{ paddingHorizontal: space.lg }}>
        <Text style={{ color: t.textDim, fontSize: font.small, marginBottom: 4 }}>Tension across the story</Text>
        <View style={[cardStyle(t, { padded: false }), { height: H, overflow: 'hidden' }]} testID="tension-line" accessibilityLabel={`Tension line with ${pts.length} beats`}>
          <Svg width={W} height={H}>
            {[0.25, 0.5, 0.75].map((g) => (
              <Line key={g} x1={0} x2={W} y1={pad + (1 - g) * (H - pad * 2)} y2={pad + (1 - g) * (H - pad * 2)} stroke={alpha(t.border, 0.6)} strokeWidth={1} />
            ))}
            {pts.length > 1 && <Polyline points={pts.map((p) => `${xy(p).x},${xy(p).y}`).join(' ')} fill="none" stroke={colour} strokeWidth={2.5} strokeLinejoin="round" />}
            {pts.map((p) => (
              <Circle key={p.beatId} cx={xy(p).x} cy={xy(p).y} r={4} fill={t.bg} stroke={colour} strokeWidth={2} />
            ))}
          </Svg>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: space.lg, gap: space.md, alignItems: 'flex-start' }}>
        {acts.map((a, i) => (
          <View key={a.id} style={[cardStyle(t, { padded: true }), { width: 240, gap: space.sm }]} testID={`act-${i + 1}`}>
            <Row>
              <Text style={{ flex: 1, color: t.text, fontSize: font.body, fontWeight: '700' }} numberOfLines={2}>
                {a.title}
              </Text>
              <IconButton icon="ellipsis-horizontal" label={`More for ${a.title}`} onPress={() => void actMenu(a, i)} testID={`act-menu-${i + 1}`} />
            </Row>
            {a.beats.map((b) => (
              <Pressable key={b.id} onPress={() => router.push(`/story/${storyId}/beat/${b.id}`)} accessibilityRole="button" accessibilityLabel={`${b.title}. ${BEAT_LABEL[b.kind]}, tension ${b.tension}`} testID={`beat-${b.title}`} style={({ pressed }) => [{ borderLeftWidth: 3, borderLeftColor: colour, backgroundColor: t.surface2, padding: space.sm, borderRadius: t.r.sm, gap: 2 }, pressed && { opacity: 0.8 }]}>
                <Text style={{ color: t.text, fontSize: font.small + 1 }} numberOfLines={3}>
                  {b.title}
                </Text>
                <Text style={{ color: t.textFaint, fontSize: font.tiny + 1 }}>{`${BEAT_LABEL[b.kind]} · tension ${b.tension}`}</Text>
              </Pressable>
            ))}
            <Button compact icon="add" title="Beat" onPress={() => void addBeat(a)} testID={`add-beat-${i + 1}`} />
          </View>
        ))}
        <Pressable
          onPress={async () => {
            const title = await askText('New act', '', { placeholder: `Act ${acts.length + 1}`, ok: 'Add' });
            if (title !== null) await act((db) => S.addAct(db, storyId, title));
          }}
          accessibilityRole="button"
          accessibilityLabel="Add an act"
          testID="add-act"
          style={({ pressed }) => [{ width: 140, minHeight: 120, borderWidth: 1, borderStyle: 'dashed', borderColor: t.border, borderRadius: t.r.md, alignItems: 'center', justifyContent: 'center', gap: 4 }, pressed && { opacity: 0.8 }]}
        >
          <Icon name="add" size={22} color={t.textDim} />
          <Text style={{ color: t.textDim, fontSize: font.small }}>Act</Text>
        </Pressable>
      </ScrollView>
    </ScrollView>
  );
}
