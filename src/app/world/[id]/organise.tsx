/**
 * Organise a world (Open World's extras): quick capture into the inbox, collections, tags,
 * type filters, stale drafts and moving things into a project world.
 */
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb } from '../../../db/client';
import * as repo from '../../../db/repo';
import { addToCollection, collectionItems, createCollection, deleteCollection, listCollections, removeFromCollection, renameCollection, staleItems, type ItemType } from '../../../db/worlds';
import { MoveToWorld, type MoveTarget } from '../../../features/worlds/MoveToWorld';
import { useWorld } from '../../../features/worlds/useWorld';
import { askText, choose, confirm, toast } from '../../../ui/Dialogs';
import { Button, Chip, Empty, Field, Icon, IconButton, Row, cardStyle, pageStyle, type IconName } from '../../../ui/kit';
import { displayText, font, space, useTheme } from '../../../ui/theme';

interface Item {
  type: ItemType;
  id: string;
  title: string;
  sub: string;
  at: number;
  tags: string[];
}

type TypeFilter = 'all' | ItemType;
const ICON: Record<ItemType, IconName> = { song: 'musical-notes-outline', idea: 'bulb-outline', setlist: 'list-outline' };
const DAY = 86_400_000;

const ago = (at: number) => {
  const d = Math.floor((Date.now() - at) / DAY);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
};

export default function Organise() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { world } = useWorld(id);
  const [items, setItems] = useState<Item[]>([]);
  const [collections, setCollections] = useState<{ id: string; name: string; count: number }[]>([]);
  const [stale, setStale] = useState<Set<string>>(new Set());
  const [type, setType] = useState<TypeFilter>('all');
  const [tag, setTag] = useState<string | null>(null);
  const [onlyStale, setOnlyStale] = useState(false);
  const [coll, setColl] = useState<string | null>(null);
  const [inColl, setInColl] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [capture, setCapture] = useState('');
  const [moving, setMoving] = useState<MoveTarget | null>(null);

  const load = useCallback(async () => {
    const db = await getDb();
    const [songs, ideas, sets, cols, st] = await Promise.all([repo.listSongs(db, { world: id }), repo.listIdeas(db, false, id), repo.listSetlists(db, id), listCollections(db, id), staleItems(db, id)]);
    setItems([
      ...songs.map((s) => ({ type: 'song' as const, id: s.id, title: s.title || 'Untitled', sub: s.preview, at: Math.max(s.updatedAt, s.openedAt), tags: s.tags })),
      ...ideas.map((i) => ({ type: 'idea' as const, id: i.id, title: i.text.split('\n')[0] || (i.recording ? 'A recorded idea' : 'Idea'), sub: i.kind === 'audio' ? 'Recorded idea' : 'Idea', at: i.createdAt, tags: [] })),
      ...sets.map((l) => ({ type: 'setlist' as const, id: l.id, title: l.name, sub: `${l.songs} song${l.songs === 1 ? '' : 's'}`, at: l.updatedAt, tags: [] })),
    ].sort((a, b) => b.at - a.at));
    setCollections(cols);
    setStale(new Set(st.map((s) => `${s.type}:${s.id}`)));
  }, [id]);
  const loadColl = useCallback(async () => {
    if (!coll) return setInColl(new Set());
    setInColl(new Set((await collectionItems(await getDb(), coll)).map((i) => `${i.type}:${i.id}`)));
  }, [coll]);
  useFocusEffect(
    useCallback(() => {
      void load();
      void loadColl();
    }, [load, loadColl])
  );

  const tags = useMemo(() => [...new Set(items.flatMap((i) => i.tags))].sort(), [items]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        (type === 'all' || i.type === type) &&
        (!tag || i.tags.includes(tag)) &&
        (!onlyStale || stale.has(`${i.type}:${i.id}`)) &&
        (!coll || inColl.has(`${i.type}:${i.id}`)) &&
        (!q || i.title.toLowerCase().includes(q) || i.sub.toLowerCase().includes(q))
    );
  }, [items, type, tag, onlyStale, stale, coll, inColl, query]);

  const add = async () => {
    const v = capture.trim();
    if (!v) return;
    const db = await getDb();
    const idea = await repo.addIdea(db, 'text', v, null, id);
    if (coll) await addToCollection(db, coll, 'idea', idea.id);
    setCapture('');
    await load();
    await loadColl();
  };

  const open = (i: Item) => {
    if (i.type === 'song') router.push(`/song/${i.id}`);
    else if (i.type === 'setlist') router.push(`/setlist/${i.id}`);
    else router.push('/inbox');
  };

  const newCollection = async () => {
    const name = await askText('New collection', '', { placeholder: 'e.g. Rainy-day lines, Maybe for Soap', ok: 'Create' });
    if (!name?.trim()) return null;
    const c = await createCollection(await getDb(), id, name);
    await load();
    return c;
  };

  const collMenu = async (c: { id: string; name: string }) => {
    const v = await choose(c.name, [
      { label: 'Rename', value: 'rename' },
      { label: 'Delete collection', value: 'delete', danger: true },
    ]);
    const db = await getDb();
    if (v === 'rename') {
      const name = await askText('Collection name', c.name);
      if (name) await renameCollection(db, c.id, name);
    } else if (v === 'delete' && (await confirm(`Delete “${c.name}”?`, 'Only the collection goes. What was in it stays.', 'Delete', true))) {
      await deleteCollection(db, c.id);
      if (coll === c.id) setColl(null);
    }
    void load();
  };

  const itemMenu = async (i: Item) => {
    const opts = [
      { label: 'Open', value: 'open' },
      { label: 'Add to collection…', value: 'collect' },
      ...(coll && inColl.has(`${i.type}:${i.id}`) ? [{ label: 'Remove from this collection', value: 'uncollect' }] : []),
      { label: world?.kind === 'open' ? 'Promote to a world…' : 'Move to another world…', value: 'move' },
    ];
    const v = await choose(i.title, opts);
    const db = await getDb();
    if (v === 'open') open(i);
    else if (v === 'move') setMoving({ type: i.type, id: i.id, title: i.title, fromWorld: id });
    else if (v === 'uncollect' && coll) {
      await removeFromCollection(db, coll, i.type, i.id);
      void load();
      void loadColl();
    } else if (v === 'collect') {
      const pick = await choose('Add to collection', [...collections.map((c) => ({ label: c.name, value: c.id })), { label: 'New collection…', value: '__new' }]);
      const cid = pick === '__new' ? await newCollection() : pick;
      if (!cid) return;
      await addToCollection(db, cid, i.type, i.id);
      toast(`Added to ${collections.find((c) => c.id === cid)?.name ?? 'collection'}`);
      void load();
      void loadColl();
    }
  };

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="organise-page">
      <Row style={{ minHeight: 52, paddingHorizontal: space.xs, alignItems: 'center' }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/world/${id}`))} testID="organise-back" />
        <View style={{ flex: 1 }}>
          <Text style={[{ color: t.text }, displayText(t, 22)]} accessibilityRole="header" numberOfLines={1}>
            Organise
          </Text>
          <Text style={{ color: t.textDim, fontSize: font.small }} numberOfLines={1}>
            {world?.name ?? ''}
          </Text>
        </View>
      </Row>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl, maxWidth: 760, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={[cardStyle(t, { padded: true }), { gap: space.sm }]}>
          <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700' }}>INBOX · QUICK CAPTURE</Text>
          <Row style={{ alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Field value={capture} onChangeText={setCapture} placeholder="A line, a title, a scene, a thought…" onSubmitEditing={() => void add()} returnKeyType="done" testID="org-capture" />
            </View>
            <IconButton icon="arrow-up-circle" label="Save to inbox" onPress={() => void add()} disabled={!capture.trim()} testID="org-capture-save" />
          </Row>
        </View>

        <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700' }}>COLLECTIONS</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <Row style={{ gap: space.xs }}>
            <Chip label="Everything" selected={!coll} onPress={() => setColl(null)} testID="collection-all" />
            {collections.map((c) => (
              <Chip key={c.id} label={`${c.name} · ${c.count}`} selected={coll === c.id} onPress={() => setColl(coll === c.id ? null : c.id)} onLongPress={() => void collMenu(c)} testID={`collection-${c.name}`} />
            ))}
            <Chip label="+ New" onPress={() => void newCollection()} testID="new-collection" />
          </Row>
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Row style={{ gap: space.xs }}>
            {(['all', 'song', 'idea', 'setlist'] as TypeFilter[]).map((k) => (
              <Chip key={k} label={k === 'all' ? 'All' : k === 'song' ? 'Songs' : k === 'idea' ? 'Ideas' : 'Setlists'} selected={type === k} onPress={() => setType(k)} testID={`org-type-${k}`} />
            ))}
            <Chip label={`Stale · ${stale.size}`} selected={onlyStale} onPress={() => setOnlyStale(!onlyStale)} testID="org-stale" />
          </Row>
        </ScrollView>
        {tags.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Row style={{ gap: space.xs }}>
              {tags.map((g) => (
                <Chip key={g} label={`#${g}`} selected={tag === g} onPress={() => setTag(tag === g ? null : g)} testID={`org-tag-${g}`} />
              ))}
            </Row>
          </ScrollView>
        )}
        <Field value={query} onChangeText={setQuery} placeholder="Search this world" testID="org-search" />
        {onlyStale && <Text style={{ color: t.textDim, fontSize: font.small }}>Untouched for 30 days or more. Finish them, move them to a world, or let them rest.</Text>}

        {shown.length === 0 ? (
          <Empty icon="file-tray-outline" title={items.length ? 'Nothing matches' : 'Nothing here yet'} hint={items.length ? 'Try another filter.' : 'Capture an idea above, or write a song from Songs.'} />
        ) : (
          shown.map((i) => (
            <Pressable key={`${i.type}:${i.id}`} onPress={() => open(i)} onLongPress={() => void itemMenu(i)} accessibilityRole="button" accessibilityHint="Long-press for options" testID={`org-item-${i.title}`} style={({ pressed }) => [cardStyle(t, { padded: true }), pressed && { opacity: 0.85 }]}>
              <Row style={{ alignItems: 'center' }}>
                <Icon name={ICON[i.type]} size={20} color={t.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontSize: font.body, fontWeight: '600' }} numberOfLines={1}>
                    {i.title}
                  </Text>
                  <Text style={{ color: t.textFaint, fontSize: font.small }} numberOfLines={1}>
                    {[i.sub, ago(i.at), stale.has(`${i.type}:${i.id}`) ? 'stale' : ''].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <IconButton icon="ellipsis-horizontal" label={`Options for ${i.title}`} onPress={() => void itemMenu(i)} testID={`org-menu-${i.title}`} />
              </Row>
            </Pressable>
          ))
        )}
        <Button icon="musical-notes" title="Go to Songs" onPress={() => router.push('/library')} kind="ghost" testID="org-songs" />
      </ScrollView>
      <MoveToWorld target={moving} onClose={() => setMoving(null)} onMoved={() => void load()} />
    </View>
  );
}
