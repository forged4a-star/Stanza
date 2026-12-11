/** One word's settings: an accent, and its own intensity (or the line's). */
import { Text, View } from 'react-native';
import { ACCENTS, type Accent } from '../../core/video/types';
import { intensityOf } from '../../core/video/intensity';
import { useVideo } from '../../store/video';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button, Chip, Row, SectionTitle, Slider } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';

const ACCENT_NAMES: Record<Accent, string> = { grow: 'Grow', shake: 'Shake', glow: 'Glow', flash: 'Colour flash', alone: 'Alone on screen' };

export function WordSheet({ target, onClose, onShow }: { target: { lineId: string; word: number } | null; onClose: () => void; onShow: (t: number) => void }) {
  const t = useTheme();
  const { project, lines, update } = useVideo();
  if (!project || !target) return <BottomSheet visible={false} onClose={onClose} testID="word-sheet">{null}</BottomSheet>;
  const line = lines.find((l) => l.lineId === target.lineId);
  const text = line?.words[target.word]?.text ?? '';
  const state = project.words.find((w) => w.lineId === target.lineId && w.word === target.word);
  const timing = project.timings.find((w) => w.lineId === target.lineId && w.word === target.word);
  const set = (patch: { accent?: Accent | null; intensity?: number | null }) => {
    const rest = project.words.filter((w) => !(w.lineId === target.lineId && w.word === target.word));
    const next = { lineId: target.lineId, word: target.word, accent: state?.accent, intensity: state?.intensity };
    if (patch.accent !== undefined) next.accent = patch.accent ?? undefined;
    if (patch.intensity !== undefined) next.intensity = patch.intensity ?? undefined;
    const keep = next.accent !== undefined || next.intensity !== undefined;
    update({ words: keep ? [...rest, next] : rest });
  };
  const own = state?.intensity;
  const value = own ?? intensityOf(project, target.lineId);
  return (
    <BottomSheet visible onClose={onClose} title={`“${text}”`} height={0.6} testID="word-sheet">
      <View style={{ paddingHorizontal: space.lg, gap: space.sm }}>
        <SectionTitle>Accent</SectionTitle>
        <Row style={{ flexWrap: 'wrap' }}>
          <Chip label="None" selected={!state?.accent} onPress={() => set({ accent: null })} testID="accent-none" />
          {ACCENTS.map((a) => (
            <Chip key={a} label={ACCENT_NAMES[a]} selected={state?.accent === a} onPress={() => set({ accent: a })} testID={`accent-${a}`} />
          ))}
        </Row>
        <SectionTitle>Intensity</SectionTitle>
        <Text style={{ color: t.textDim, fontSize: font.small }}>{own === undefined ? `Same as its line (${value})` : `This word: ${own}`}</Text>
        <Slider value={value / 100} onChange={(v) => set({ intensity: Math.round(v * 100) })} label="Word intensity" testID="word-intensity" rainbow />
        <Row>
          {own !== undefined && <Button compact title="Use the line's" onPress={() => set({ intensity: null })} testID="word-intensity-clear" />}
          {timing && <Button compact icon="eye-outline" title="Show it in the preview" onPress={() => onShow(timing.start)} testID="word-play" />}
        </Row>
      </View>
    </BottomSheet>
  );
}
