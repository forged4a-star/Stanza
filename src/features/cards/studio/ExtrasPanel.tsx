/** Shape of the card, margins, frame, text effect and little touches (quote marks, bar, divider, part name). */
import { ScrollView } from 'react-native';
import { EFFECTS, FRAMES, SHAPES, SHAPE_NAMES, type Effect, type Frame } from '../../../core/cards/spec';
import { useCardStudio } from '../../../store/cardStudio';
import { ToggleRow } from '../../../ui/kit';
import { space } from '../../../ui/theme';
import { ChipRow, ColourRow, Label, RangeSlider } from './parts';

const FRAME_NAMES: Record<Frame, string> = { none: 'None', thin: 'Thin', double: 'Double', rounded: 'Rounded', corners: 'Corners' };
const EFFECT_NAMES: Record<Effect, string> = { none: 'None', shadow: 'Shadow', outline: 'Outline', glow: 'Glow' };

export function ExtrasPanel() {
  const spec = useCardStudio((s) => s.spec);
  const st = useCardStudio.getState;
  const d = spec.decor;
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
      <Label>Shape</Label>
      <ChipRow options={SHAPES.map((s) => ({ value: s, label: SHAPE_NAMES[s] }))} value={spec.canvas.shape} onChange={(s) => st().set('canvas', { shape: s })} prefix="shape" />
      <RangeSlider label="Margin" value={spec.canvas.padding} min={48} max={200} onChange={(v) => st().set('canvas', { padding: Math.round(v) }, { live: true })} testID="padding" format={(v) => `${Math.round(v)}`} />
      <Label>Frame</Label>
      <ChipRow options={FRAMES.map((f) => ({ value: f, label: FRAME_NAMES[f] }))} value={d.frame} onChange={(f) => st().set('decor', { frame: f })} prefix="frame" />
      {d.frame !== 'none' && <ColourRow label="Frame colour" value={d.frameColour} onChange={(c) => st().set('decor', { frameColour: c })} testID="frame-colour" />}
      <Label>Text effect</Label>
      <ChipRow options={EFFECTS.map((e) => ({ value: e, label: EFFECT_NAMES[e] }))} value={d.effect} onChange={(e) => st().set('decor', { effect: e })} prefix="effect" />
      {d.effect !== 'none' && <ColourRow label="Effect colour" value={d.effectColour} onChange={(c) => st().set('decor', { effectColour: c })} testID="effect-colour" />}
      <Label>Touches</Label>
      <ToggleRow label="Big quote marks" value={d.quotes} onChange={(v) => st().set('decor', { quotes: v })} testID="quotes" />
      <ToggleRow label="Accent bar above the words" value={d.accentBar} onChange={(v) => st().set('decor', { accentBar: v })} testID="accent-bar" />
      <ToggleRow label="Line under the words" value={d.divider} onChange={(v) => st().set('decor', { divider: v })} testID="divider" />
      <ToggleRow label="Name of the part (Verse, Chorus…)" value={d.sectionLabel} onChange={(v) => st().set('decor', { sectionLabel: v })} testID="section-label" />
    </ScrollView>
  );
}
