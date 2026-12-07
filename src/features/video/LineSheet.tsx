/** One line's settings: how it comes in, how intense it is, and timing it again. */
import { Text, View } from 'react-native';
import { ENTRANCES, type Entrance } from '../../core/video/types';
import { intensityOf } from '../../core/video/intensity';
import { useVideo } from '../../store/video';
import { BottomSheet } from '../../ui/BottomSheet';
import { toast } from '../../ui/Dialogs';
import { Button, Chip, Row, SectionTitle, Slider } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';

const ENTRANCE_NAMES: Record<Entrance, string> = { pop: 'Pop', slide: 'Slide up', type: 'Type on', fade: 'Fade', bounce: 'Bounce' };

export function LineSheet({ lineId, onClose }: { lineId: string | null; onClose: () => void }) {
  const t = useTheme();
  const { project, lines, update, timeLyrics, status } = useVideo();
  if (!project || !lineId) return <BottomSheet visible={false} onClose={onClose} testID="line-sheet">{null}</BottomSheet>;
  const line = lines.find((l) => l.lineId === lineId);
  const state = project.lines.find((l) => l.lineId === lineId);
  const set = (patch: { entrance?: Entrance; intensity?: number }) =>
    update({ lines: project.lines.map((l) => (l.lineId === lineId ? { ...l, ...patch } : l)) });
  const value = intensityOf(project, lineId);
  return (
    <BottomSheet visible onClose={onClose} title={line?.text ?? 'Line'} height={0.62} testID="line-sheet">
      <View style={{ paddingHorizontal: space.lg, gap: space.sm }}>
        <SectionTitle>How it comes in</SectionTitle>
        <Row style={{ flexWrap: 'wrap' }}>
          {ENTRANCES.map((e) => (
            <Chip key={e} label={ENTRANCE_NAMES[e]} selected={state?.entrance === e} onPress={() => set({ entrance: e })} testID={`entrance-${e}`} />
          ))}
        </Row>
        <SectionTitle>Intensity</SectionTitle>
        <Text style={{ color: t.textDim, fontSize: font.small }}>{value <= 30 ? 'Calm: slow cuts, soft text' : value <= 70 ? 'Building: cuts on the beat, zoom punches' : 'Max: rapid-fire cuts, shake, flash'} · {value}</Text>
        <Slider value={value / 100} onChange={(v) => set({ intensity: Math.round(v * 100) })} label="Line intensity" testID="line-intensity" rainbow />
        <Button
          icon="pulse"
          title={status === 'timing' ? 'Listening…' : 'Time this line again'}
          onPress={() => void timeLyrics({ onlyLineIds: [lineId] }).catch(() => toast('Could not read the sound'))}
          testID="retime-line"
        />
      </View>
    </BottomSheet>
  );
}
