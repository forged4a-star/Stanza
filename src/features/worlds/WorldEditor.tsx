/** Create or edit a world: name, cover colour and notes. Open World keeps its name and can't be deleted. */
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { WORLD_COLORS } from '../../core/worlds/format';
import type { World } from '../../db/worlds';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button, Field, Icon, Row } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';

export interface WorldDraft {
  name: string;
  color: string;
  notes: string;
}

export function WorldEditor({ visible, world, onClose, onSave, onDelete }: { visible: boolean; world: World | null; onClose: () => void; onSave: (d: WorldDraft) => void; onDelete?: () => void }) {
  const t = useTheme();
  const [d, setD] = useState<WorldDraft>({ name: '', color: WORLD_COLORS[0], notes: '' });
  useEffect(() => {
    if (visible) setD(world ? { name: world.name, color: world.color || WORLD_COLORS[0], notes: world.notes } : { name: '', color: WORLD_COLORS[Math.floor(Math.random() * WORLD_COLORS.length)], notes: '' });
  }, [visible, world]);
  const open = world?.kind === 'open';
  return (
    <BottomSheet visible={visible} onClose={onClose} title={world ? 'Edit world' : 'New world'} height={0.8} testID="world-editor">
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }} keyboardShouldPersistTaps="handled">
        {open ? (
          <Text style={{ color: t.textDim, fontSize: font.small }}>Open World is built in. It holds loose drafts, ideas and anything that isn't part of a project.</Text>
        ) : (
          <Field label="Name" value={d.name} onChangeText={(name) => setD({ ...d, name })} placeholder="e.g. This is Soap" autoFocus={!world} testID="world-name" maxLength={60} />
        )}
        <View style={{ gap: space.xs }}>
          <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '600' }}>Cover colour</Text>
          <Row style={{ flexWrap: 'wrap', gap: space.sm }}>
            {WORLD_COLORS.map((c) => (
              <Pressable
                key={c}
                onPress={() => setD({ ...d, color: c })}
                accessibilityRole="radio"
                accessibilityState={{ checked: d.color === c }}
                accessibilityLabel={`Colour ${c}`}
                testID={`world-color-${c.slice(1)}`}
                style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c, alignItems: 'center', justifyContent: 'center', borderWidth: d.color === c ? 3 : 0, borderColor: t.text }}
              >
                {d.color === c && <Icon name="checkmark" size={18} color="#fff" />}
              </Pressable>
            ))}
          </Row>
        </View>
        <Field label="Notes" value={d.notes} onChangeText={(notes) => setD({ ...d, notes })} placeholder="What this world is about, the tone, anything to remember" multiline style={{ minHeight: 110, textAlignVertical: 'top', paddingTop: space.sm }} testID="world-notes" />
        <Button kind="primary" icon="checkmark" title={world ? 'Save' : 'Create world'} onPress={() => onSave(d)} disabled={!open && !d.name.trim()} testID="world-create" />
        {onDelete && !open && <Button kind="danger" icon="trash-outline" title="Delete world" onPress={onDelete} testID="world-delete" />}
      </ScrollView>
    </BottomSheet>
  );
}
