/** Move (promote) a song, idea or setlist to another world. Characters and places can come along. */
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../ui/motion';
import { getDb } from '../../db/client';
import { createWorld, listEntities, listWorlds, moveToWorld, type ItemType, type WorldEntity, type WorldSummary } from '../../db/worlds';
import { BottomSheet } from '../../ui/BottomSheet';
import { askText, toast } from '../../ui/Dialogs';
import { Button, Icon, Row, cardStyle } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';
import { WORLD_COLORS } from '../../core/worlds/format';

export interface MoveTarget {
  type: ItemType;
  id: string;
  title: string;
  fromWorld: string;
}

export function MoveToWorld({ target, onClose, onMoved }: { target: MoveTarget | null; onClose: () => void; onMoved?: (worldId: string, worldName: string) => void }) {
  const t = useTheme();
  const [worlds, setWorlds] = useState<WorldSummary[]>([]);
  const [cast, setCast] = useState<WorldEntity[]>([]);
  const [bring, setBring] = useState<Set<string>>(new Set());
  const [to, setTo] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setTo(null);
    setBring(new Set());
    (async () => {
      const db = await getDb();
      setWorlds((await listWorlds(db)).filter((w) => w.id !== target.fromWorld));
      setCast(await listEntities(db, target.fromWorld));
    })();
  }, [target]);

  const newWorld = async () => {
    const name = await askText('New world', '', { placeholder: 'e.g. This is Soap', ok: 'Create' });
    if (!name?.trim()) return;
    const w = await createWorld(await getDb(), { name, color: WORLD_COLORS[Math.floor(Math.random() * WORLD_COLORS.length)] });
    setWorlds((ws) => [...ws, { ...w, songs: 0, ideas: 0, setlists: 0, characters: 0, places: 0, comics: 0, stories: 0 }]);
    setTo(w.id);
  };

  const go = async () => {
    if (!target || !to) return;
    const w = worlds.find((x) => x.id === to);
    await moveToWorld(await getDb(), target.type, target.id, to, { entityIds: [...bring] });
    toast(`Moved to ${w?.name ?? 'world'}`);
    onMoved?.(to, w?.name ?? '');
    onClose();
  };

  return (
    <BottomSheet visible={!!target} onClose={onClose} title="Move to world" height={0.8} testID="move-world-sheet">
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.sm }}>
        <Text style={{ color: t.textDim, fontSize: font.small }}>{target ? `“${target.title || 'Untitled'}” will belong to the world you pick.` : ''}</Text>
        {worlds.map((w) => {
          const on = to === w.id;
          return (
            <Pressable key={w.id} onPress={() => setTo(w.id)} accessibilityRole="radio" accessibilityState={{ checked: on }} testID={`move-to-${w.id}`} style={[cardStyle(t, { padded: true }), on && { borderColor: t.accent, borderWidth: 2 }]}>
              <Row style={{ alignItems: 'center' }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: w.kind === 'open' ? t.textFaint : w.color || t.accent }} />
                <Text style={{ flex: 1, color: t.text, fontSize: font.body, fontWeight: '700' }} numberOfLines={1}>
                  {w.name}
                </Text>
                {on && <Icon name="checkmark-circle" size={22} color={t.accent} />}
              </Row>
            </Pressable>
          );
        })}
        <Button icon="add" title="New world…" onPress={() => void newWorld()} testID="move-new-world" />
        {cast.length > 0 && to && (
          <View style={{ gap: space.xs, marginTop: space.sm }}>
            <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700' }}>BRING ALONG (copied, the originals stay)</Text>
            {cast.map((e) => {
              const on = bring.has(e.id);
              return (
                <Pressable
                  key={e.id}
                  onPress={() => {
                    const next = new Set(bring);
                    if (on) next.delete(e.id);
                    else next.add(e.id);
                    setBring(next);
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  testID={`bring-${e.name}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm }}
                >
                  <Icon name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? t.accent : t.textDim} />
                  <Text style={{ color: t.text, fontSize: font.body }}>{e.name}</Text>
                  <Text style={{ color: t.textFaint, fontSize: font.small }}>{e.kind === 'place' ? 'place' : e.role || 'character'}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
        <Button kind="primary" icon="arrow-forward" title="Move" disabled={!to} onPress={() => void go()} testID="move-confirm" style={{ marginTop: space.md }} />
      </ScrollView>
    </BottomSheet>
  );
}
