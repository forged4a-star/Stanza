/** Create or edit a world: name and notes. Open World keeps its name and can't be deleted. */
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { World } from '../../db/worlds';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button, Field } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';

export interface WorldDraft {
  name: string;
  notes: string;
}

export function WorldEditor({ visible, world, onClose, onSave, onDelete }: { visible: boolean; world: World | null; onClose: () => void; onSave: (d: WorldDraft) => void; onDelete?: () => void }) {
  const t = useTheme();
  const [d, setD] = useState<WorldDraft>({ name: '', notes: '' });
  useEffect(() => {
    if (visible) setD(world ? { name: world.name, notes: world.notes } : { name: '', notes: '' });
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
        <Field label="Notes" value={d.notes} onChangeText={(notes) => setD({ ...d, notes })} placeholder="What this world is about, the tone, anything to remember" multiline style={{ minHeight: 110, textAlignVertical: 'top', paddingTop: space.sm }} testID="world-notes" />
        <Button kind="primary" icon="checkmark" title={world ? 'Save' : 'Create world'} onPress={() => onSave(d)} disabled={!open && !d.name.trim()} testID="world-create" />
        {onDelete && !open && <Button kind="danger" icon="trash-outline" title="Delete world" onPress={onDelete} testID="world-delete" />}
      </ScrollView>
    </BottomSheet>
  );
}
