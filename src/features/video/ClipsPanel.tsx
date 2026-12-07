/** The clips behind the lyrics: add, order, pin to a line, and how they cut. */
import { ScrollView, Text, View } from 'react-native';
import { useVideo } from '../../store/video';
import { BottomSheet } from '../../ui/BottomSheet';
import { choose, toast } from '../../ui/Dialogs';
import { Button, Chip, IconButton, Row, SectionTitle } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';
import { pickClips } from '../../video/media';

export function ClipsPanel({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const { project, lines, update } = useVideo();
  if (!project) return null;
  const clips = project.clips;
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= clips.length) return;
    const next = clips.slice();
    [next[i], next[j]] = [next[j], next[i]];
    update({ clips: next });
  };
  const pin = async (i: number) => {
    const v = await choose('Pin this clip to a line', [{ label: 'Not pinned', value: '' }, ...lines.map((l) => ({ label: l.text, value: l.lineId }))]);
    if (v === null) return;
    update({ clips: clips.map((c, k) => (k === i ? { ...c, pinnedLineId: v || undefined } : c)) });
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Clips" height={0.75} testID="clips-sheet">
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.sm, paddingBottom: space.xl }}>
        <Button
          kind="primary"
          icon="add"
          title="Add clips and photos"
          onPress={async () => {
            try {
              const add = await pickClips();
              if (add.length) update({ clips: [...clips, ...add], background: 'clips' });
            } catch {
              toast('Could not add those clips');
            }
          }}
          testID="add-clips"
        />
        {clips.length === 0 && <Text style={{ color: t.textDim, fontSize: font.small }}>Add a handful of short clips or photos. Stanza cuts between them for you.</Text>}
        {clips.map((c, i) => (
          <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: t.border }} testID={`clip-${i}`}>
            <View style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: t.palette[i % t.palette.length] }} />
            <Text style={{ flex: 1, color: c.missing ? t.danger : t.text, fontSize: font.small + 1 }} numberOfLines={1}>
              {c.kind === 'photo' ? 'Photo' : `Video · ${Math.round(c.duration)} s`}
              {c.pinnedLineId ? ` · pinned to “${lines.find((l) => l.lineId === c.pinnedLineId)?.text ?? 'a line'}”` : ''}
              {c.missing ? ' · missing' : ''}
            </Text>
            <IconButton icon="pin-outline" label="Pin to a line" size={18} onPress={() => void pin(i)} />
            <IconButton icon="arrow-up" label="Move up" size={18} onPress={() => move(i, -1)} />
            <IconButton icon="arrow-down" label="Move down" size={18} onPress={() => move(i, 1)} />
            <IconButton icon="close" label="Remove" size={18} onPress={() => update({ clips: clips.filter((_, k) => k !== i) })} />
          </View>
        ))}
        <SectionTitle>How they cut</SectionTitle>
        <Row style={{ flexWrap: 'wrap' }}>
          <Chip label="At each line" selected={project.cutMode === 'lines'} onPress={() => update({ cutMode: 'lines' })} testID="cut-lines" />
          <Chip label="On the beat" selected={project.cutMode === 'bars'} onPress={() => update({ cutMode: 'bars' })} testID="cut-bars" />
        </Row>
        {project.cutMode === 'bars' && (
          <>
            <Row>
              <Chip label="Every bar" selected={project.barsPerCut === 1} onPress={() => update({ barsPerCut: 1 })} />
              <Chip label="Every 2 bars" selected={project.barsPerCut === 2} onPress={() => update({ barsPerCut: 2 })} />
            </Row>
            <Row>
              <Text style={{ flex: 1, color: t.textDim }}>{`First beat at ${project.beatOffset.toFixed(2)} s · ${project.bpm ?? 90} bpm`}</Text>
              <Button compact title="−" onPress={() => update({ beatOffset: Math.max(0, Math.round((project.beatOffset - 0.05) * 100) / 100) })} testID="beat-offset-down" />
              <Button compact title="+" onPress={() => update({ beatOffset: Math.round((project.beatOffset + 0.05) * 100) / 100 })} testID="beat-offset" />
            </Row>
          </>
        )}
        <Button icon="shuffle" title="Shuffle where clips start" onPress={() => update({ seed: Math.floor(Math.random() * 2 ** 31) })} testID="shuffle" />
      </ScrollView>
    </BottomSheet>
  );
}
