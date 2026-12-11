/** A world's characters and places: add, edit, search, drag to reorder, delete with undo. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WORLD_COLORS } from '../../../core/worlds/format';
import { getDb } from '../../../db/client';
import { deleteEntity, listEntities, reorderEntities, saveEntity, type EntityKind, type WorldEntity } from '../../../db/worlds';
import { appearsIn, type Appearance } from '../../../db/appears';
import { useWorld } from '../../../features/worlds/useWorld';
import { BottomSheet } from '../../../ui/BottomSheet';
import { confirm, toast } from '../../../ui/Dialogs';
import { DraggableList } from '../../../ui/DraggableList';
import { Button, Empty, Field, Icon, IconButton, ListItem, Row, Segmented, cardStyle, pageStyle } from '../../../ui/kit';
import { displayText, font, space, useTheme } from '../../../ui/theme';

const ROW = 76;
const WORDS: Record<EntityKind, { one: string; many: string; role: string; rolePh: string; descPh: string }> = {
  character: { one: 'character', many: 'Characters', role: 'Role', rolePh: 'e.g. narrator, the rival, Soap’s sister', descPh: 'Looks, voice, what they want, what they fear' },
  place: { one: 'place', many: 'Places', role: 'Kind of place', rolePh: 'e.g. city, apartment, the laundromat', descPh: 'What it looks, sounds and smells like; when it matters' },
};

export default function Cast() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { world } = useWorld(id);
  const [kind, setKind] = useState<EntityKind>('character');
  const [items, setItems] = useState<WorldEntity[]>([]);
  const [query, setQuery] = useState('');
  const [edit, setEdit] = useState<Partial<WorldEntity> | null>(null);

  const load = useCallback(async () => setItems(await listEntities(await getDb(), id, kind)), [id, kind]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  useEffect(() => void load(), [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((e) => [e.name, e.role, e.description, e.notes].some((x) => x.toLowerCase().includes(q)));
  }, [items, query]);

  const move = async (from: number, to: number) => {
    const next = items.slice();
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m);
    setItems(next);
    await reorderEntities(await getDb(), next.map((e) => e.id));
  };

  const remove = async (e: WorldEntity) => {
    if (!(await confirm(`Delete ${e.name}?`, undefined, 'Delete', true))) return;
    await deleteEntity(await getDb(), e.id);
    setEdit(null);
    await load();
    toast(`Deleted ${e.name}`, {
      label: 'Undo',
      run: async () => {
        const db = await getDb();
        await saveEntity(db, e);
        // put it back where it was
        const list = await listEntities(db, e.worldId, e.kind);
        const ids = list.map((x) => x.id).filter((x) => x !== e.id);
        ids.splice(Math.min(e.sort, ids.length), 0, e.id);
        await reorderEntities(db, ids);
        void load();
      },
    });
  };

  const w = WORDS[kind];
  const row = (e: WorldEntity, handle?: React.ReactNode) => (
    <Pressable onPress={() => setEdit(e)} accessibilityRole="button" accessibilityLabel={`${e.name}${e.role ? `, ${e.role}` : ''}`} testID={`entity-${e.name}`} style={({ pressed }) => [cardStyle(t, { padded: false }), { height: ROW - space.sm, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, gap: space.md }, pressed && { opacity: 0.85 }]}>
      <View style={{ width: 36, height: 36, borderRadius: kind === 'place' ? 10 : 18, backgroundColor: e.color || t.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: e.color ? '#fff' : t.textDim, fontWeight: '800' }}>{e.name.slice(0, 1).toUpperCase()}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700' }} numberOfLines={1}>
          {e.name}
        </Text>
        <Text style={{ color: t.textDim, fontSize: font.small }} numberOfLines={1}>
          {e.role || e.description || 'No details yet'}
        </Text>
      </View>
      {handle}
    </Pressable>
  );

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="cast-page">
      <Row style={{ minHeight: 52, paddingHorizontal: space.xs, alignItems: 'center' }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/world/${id}`))} testID="cast-back" />
        <View style={{ flex: 1 }}>
          <Text style={[{ color: t.text }, displayText(t, 22)]} accessibilityRole="header" numberOfLines={1}>
            Characters & places
          </Text>
          <Text style={{ color: t.textDim, fontSize: font.small }} numberOfLines={1}>
            {world?.name ?? ''}
          </Text>
        </View>
        <Button compact kind="primary" icon="add" title="Add" onPress={() => setEdit({ kind, worldId: id })} testID="add-entity" />
      </Row>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl, maxWidth: 760, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <Segmented
          options={[
            { value: 'character', label: 'Characters' },
            { value: 'place', label: 'Places' },
          ]}
          value={kind}
          onChange={(k) => {
            setKind(k);
            setQuery('');
          }}
          testID="cast-kind"
        />
        {items.length > 3 && <Field value={query} onChangeText={setQuery} placeholder={`Search ${w.many.toLowerCase()}`} testID="cast-search" />}
        {items.length === 0 ? (
          <Empty icon={kind === 'place' ? 'location-outline' : 'people-outline'} title={`No ${w.many.toLowerCase()} yet`} hint={kind === 'place' ? 'Places your story, songs and comic come back to.' : 'The people in this world. Songs, story scenes and comic panels will link to them.'} />
        ) : query.trim() ? (
          shown.length ? (
            shown.map((e) => <View key={e.id}>{row(e)}</View>)
          ) : (
            <Text style={{ color: t.textDim }}>Nothing matches.</Text>
          )
        ) : (
          <DraggableList items={items} keyOf={(e) => e.id} rowHeight={ROW} onMove={(a, b) => void move(a, b)} renderHandle={() => <Icon name="reorder-three" size={24} color={t.textFaint} />} renderRow={(e, _i, handle) => row(e, handle)} />
        )}
      </ScrollView>

      <EntityEditor
        value={edit}
        onClose={() => setEdit(null)}
        onSave={async (e) => {
          await saveEntity(await getDb(), e);
          setEdit(null);
          void load();
        }}
        onDelete={(e) => void remove(e)}
      />
    </View>
  );
}

function EntityEditor({ value, onClose, onSave, onDelete }: { value: Partial<WorldEntity> | null; onClose: () => void; onSave: (e: Partial<WorldEntity> & { worldId: string; kind: EntityKind; name: string }) => void; onDelete: (e: WorldEntity) => void }) {
  const t = useTheme();
  const [d, setD] = useState<Partial<WorldEntity>>({});
  useEffect(() => {
    if (value) setD(value);
  }, [value]);
  const kind = (value?.kind ?? 'character') as EntityKind;
  const w = WORDS[kind];
  const existing = !!value?.id;
  return (
    <BottomSheet visible={!!value} onClose={onClose} title={existing ? (value?.name ?? '') : `New ${w.one}`} height={0.85} testID="entity-editor">
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md }} keyboardShouldPersistTaps="handled">
        <Field label="Name" value={d.name ?? ''} onChangeText={(name) => setD({ ...d, name })} autoFocus={!existing} maxLength={80} testID="entity-name" />
        <Field label={w.role} value={d.role ?? ''} onChangeText={(role) => setD({ ...d, role })} placeholder={w.rolePh} maxLength={120} testID="entity-role" />
        <Field label="Description" value={d.description ?? ''} onChangeText={(description) => setD({ ...d, description })} placeholder={w.descPh} multiline style={{ minHeight: 90, textAlignVertical: 'top', paddingTop: space.sm }} testID="entity-desc" />
        <Field label="Notes" value={d.notes ?? ''} onChangeText={(notes) => setD({ ...d, notes })} placeholder="Anything else: backstory, arcs, lines they'd never say" multiline style={{ minHeight: 90, textAlignVertical: 'top', paddingTop: space.sm }} testID="entity-notes" />
        <View style={{ gap: space.xs }}>
          <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '600' }}>Colour</Text>
          <Row style={{ flexWrap: 'wrap', gap: space.sm }}>
            {['', ...WORLD_COLORS].map((c) => (
              <Pressable key={c || 'none'} onPress={() => setD({ ...d, color: c })} accessibilityRole="radio" accessibilityState={{ checked: (d.color ?? '') === c }} accessibilityLabel={c ? `Colour ${c}` : 'No colour'} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c || t.surface2, borderWidth: (d.color ?? '') === c ? 3 : 1, borderColor: (d.color ?? '') === c ? t.text : t.border }} />
            ))}
          </Row>
        </View>
        <Button kind="primary" icon="checkmark" title="Save" disabled={!d.name?.trim()} onPress={() => value && onSave({ ...d, worldId: value.worldId!, kind, name: d.name ?? '' })} testID="entity-save" />
        {existing && value?.id && <AppearsIn entity={value as WorldEntity} onGo={onClose} />}
        {existing && <Button kind="danger" icon="trash-outline" title={`Delete ${w.one}`} onPress={() => onDelete(value as WorldEntity)} testID="entity-delete" />}
      </ScrollView>
    </BottomSheet>
  );
}

/** where this character or place turns up across the world's stories, comics and songs */
function AppearsIn({ entity, onGo }: { entity: WorldEntity; onGo: () => void }) {
  const t = useTheme();
  const [hits, setHits] = useState<Appearance[] | null>(null);
  useEffect(() => {
    let live = true;
    void getDb()
      .then((db) => appearsIn(db, entity.worldId, entity))
      .then((h) => live && setHits(h));
    return () => {
      live = false;
    };
  }, [entity]);
  return (
    <View testID="appears-in">
      <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '600', marginBottom: 2 }}>Appears in</Text>
      {hits && hits.length === 0 && <Text style={{ color: t.textFaint, fontSize: font.small }}>{`“${entity.name}” is not in any story, comic or song in this world yet.`}</Text>}
      {(hits ?? []).map((h) => (
        <ListItem
          key={h.route + h.label}
          icon={h.route.startsWith('/story') ? 'document-text-outline' : h.route.startsWith('/comic') ? 'grid-outline' : 'musical-notes-outline'}
          title={`${h.label} · ${h.note}`}
          subtitle={h.snippet || undefined}
          onPress={() => {
            onGo();
            router.push(h.route as never);
          }}
          testID={`appears-${h.label}`}
        />
      ))}
    </View>
  );
}
