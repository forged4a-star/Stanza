/** Pick a look: for the whole video, or (from the look lane) from a moment on. */
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../ui/motion';
import { LOOKS } from '../../core/video/looks';
import { fontFor } from '../../core/video/measure';
import { LOOK_IDS, type LookId } from '../../core/video/types';
import { useVideo } from '../../store/video';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';

/** mode: the whole video, a new shift at a time, or editing shift number `index` */
export type LookMode = { kind: 'base' } | { kind: 'new'; at: number } | { kind: 'edit'; index: number };

export function LookPanel({ mode, onClose }: { mode: LookMode | null; onClose: () => void }) {
  const t = useTheme();
  const { project, update } = useVideo();
  if (!project || !mode) return <BottomSheet visible={false} onClose={onClose} testID="look-sheet">{null}</BottomSheet>;
  const current: LookId = mode.kind === 'base' ? project.look : mode.kind === 'edit' ? project.shifts[mode.index]?.look ?? project.look : project.look;
  const pick = (look: LookId) => {
    if (mode.kind === 'base') update({ look });
    else if (mode.kind === 'new') update({ shifts: [...project.shifts, { at: Math.round(mode.at * 100) / 100, look }].sort((a, b) => a.at - b.at) });
    else update({ shifts: project.shifts.map((s, i) => (i === mode.index ? { ...s, look } : s)) });
    onClose();
  };
  const title = mode.kind === 'base' ? 'Look for the whole video' : mode.kind === 'new' ? `Look from ${mode.at.toFixed(1)} s` : `Look from ${project.shifts[mode.index]?.at.toFixed(1)} s`;
  return (
    <BottomSheet visible onClose={onClose} title={title} height={0.62} testID="look-sheet">
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.sm, paddingBottom: space.xl }}>
        {LOOK_IDS.map((id) => {
          const l = LOOKS[id];
          return (
            <Pressable key={id} onPress={() => pick(id)} style={{ padding: space.md, borderRadius: t.r.md, backgroundColor: '#161616', borderWidth: 2, borderColor: current === id ? t.accent : 'transparent' }} accessibilityRole="button" accessibilityLabel={l.name} testID={`look-${id}`}>
              <Text style={{ color: l.colour, fontFamily: fontFor(l, 3), fontSize: 26 }}>
                and I <Text style={{ color: l.accentColour }}>fall</Text>
              </Text>
              <Text style={{ color: '#bbbbbb', fontSize: font.small }}>{l.name}</Text>
            </Pressable>
          );
        })}
        {mode.kind === 'edit' && (
          <View>
            <Button kind="danger" title="Remove this change" onPress={() => (update({ shifts: project.shifts.filter((_, i) => i !== mode.index) }), onClose())} testID="shift-remove" />
          </View>
        )}
      </ScrollView>
    </BottomSheet>
  );
}
