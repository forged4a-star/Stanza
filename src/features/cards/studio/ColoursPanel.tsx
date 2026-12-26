/** Background (solid, gradient, glow, pattern or a photo), whole palettes, grain and vignette. */
import { ScrollView, View } from 'react-native';
import { Pressable } from '../../../ui/motion';
import { PALETTES } from '../../../core/cards/palettes';
import { applyPalette } from '../../../core/cards/presets';
import { BG_KINDS, PATTERNS, type BgKind, type Pattern } from '../../../core/cards/spec';
import { useCardStudio } from '../../../store/cardStudio';
import { Button, Row } from '../../../ui/kit';
import { space, useTheme } from '../../../ui/theme';
import { pickCardPhoto } from '../photo';
import { ChipRow, ColourRow, Label, RangeSlider } from './parts';

const BG_NAMES: Record<BgKind, string> = { solid: 'Solid', linear: 'Gradient', radial: 'Glow', pattern: 'Pattern', photo: 'Photo' };
const PATTERN_NAMES: Record<Pattern, string> = { dots: 'Dots', grid: 'Grid', stripes: 'Stripes', checker: 'Checks', waves: 'Waves' };

export function ColoursPanel() {
  const t = useTheme();
  const spec = useCardStudio((s) => s.spec);
  const st = useCardStudio.getState;
  const bg = spec.background;
  const setStop = (i: number, c: string) => st().set('background', { stops: bg.stops.map((s, k) => (k === i ? c : s)) });
  const choosePhoto = async () => {
    const uri = await pickCardPhoto();
    if (uri) st().set('background', { kind: 'photo', photo: uri });
  };

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
      <Label>Palettes</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Row style={{ gap: 6, paddingRight: space.lg }}>
          {PALETTES.map((p) => (
            <Pressable key={p.id} onPress={() => st().applySpec(applyPalette(st().spec, p))} accessibilityRole="button" accessibilityLabel={`${p.name} colours`} testID={`palette-${p.id}`} style={{ width: 44, height: 44, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: t.border }}>
              <View style={{ flex: 2, backgroundColor: p.bg }} />
              <View style={{ flex: 1, flexDirection: 'row' }}>
                <View style={{ flex: 1, backgroundColor: p.fg }} />
                <View style={{ flex: 1, backgroundColor: p.accent }} />
              </View>
            </Pressable>
          ))}
        </Row>
      </ScrollView>

      <Label>Background</Label>
      <ChipRow options={BG_KINDS.map((k) => ({ value: k, label: BG_NAMES[k] }))} value={bg.kind} onChange={(k) => (k === 'photo' && !bg.photo ? void choosePhoto() : st().set('background', { kind: k }))} prefix="bg" />
      {(bg.kind === 'solid' || bg.kind === 'pattern') && <ColourRow label="Colour" value={bg.base} onChange={(c) => st().set('background', { base: c })} testID="bg-colour" extra={bg.stops} />}
      {(bg.kind === 'linear' || bg.kind === 'radial') && (
        <>
          {bg.stops.map((c, i) => (
            <ColourRow key={i} label={i === 0 ? 'From' : i === bg.stops.length - 1 ? 'To' : 'Through'} value={c} onChange={(x) => setStop(i, x)} testID={`stop-${i}`} />
          ))}
          <Row style={{ gap: space.xs, marginTop: space.sm }}>
            {bg.stops.length < 3 && <Button compact icon="add" title="Add a colour" onPress={() => st().set('background', { stops: [bg.stops[0], bg.stops[1], bg.base] })} testID="stop-add" />}
            {bg.stops.length > 2 && <Button compact icon="remove" title="Two colours" onPress={() => st().set('background', { stops: bg.stops.slice(0, 2) })} testID="stop-remove" />}
          </Row>
          {bg.kind === 'linear' && <RangeSlider label="Angle" value={bg.angle} min={0} max={360} onChange={(v) => st().set('background', { angle: Math.round(v) }, { live: true })} testID="bg-angle" format={(v) => `${Math.round(v)}°`} />}
        </>
      )}
      {bg.kind === 'pattern' && (
        <>
          <Label>Pattern</Label>
          <ChipRow options={PATTERNS.map((p) => ({ value: p, label: PATTERN_NAMES[p] }))} value={bg.pattern} onChange={(p) => st().set('background', { pattern: p })} prefix="pattern" />
          <ColourRow label="Pattern colour" value={bg.patternColour} onChange={(c) => st().set('background', { patternColour: c })} testID="pattern-colour" />
        </>
      )}
      {bg.kind === 'photo' && (
        <>
          <Button icon="image-outline" title={bg.photo ? 'Change the photo' : 'Choose a photo'} onPress={() => void choosePhoto()} style={{ marginTop: space.sm }} testID="pick-photo" />
          <RangeSlider label="Darken" value={bg.dim} min={0} max={0.85} onChange={(v) => st().set('background', { dim: Math.round(v * 100) / 100 }, { live: true })} testID="bg-dim" format={(v) => `${Math.round(v * 100)}%`} />
          <ColourRow label="Tint" value={bg.tint ?? bg.base} onChange={(c) => st().set('background', { tint: c })} testID="bg-tint" />
          {bg.tint && <Button compact icon="close" title="No tint" onPress={() => st().set('background', { tint: null })} testID="bg-tint-off" />}
        </>
      )}
      {bg.kind !== 'photo' && (
        <Button compact kind="ghost" icon="image-outline" title="Use a photo instead" onPress={() => void choosePhoto()} style={{ marginTop: space.sm, alignSelf: 'flex-start' }} testID="pick-photo" />
      )}
      <RangeSlider label="Film grain" value={bg.grain} min={0} max={1} onChange={(v) => st().set('background', { grain: Math.round(v * 100) / 100 }, { live: true })} testID="bg-grain" format={(v) => `${Math.round(v * 100)}%`} />
      <RangeSlider label="Dark edges" value={bg.vignette} min={0} max={1} onChange={(v) => st().set('background', { vignette: Math.round(v * 100) / 100 }, { live: true })} testID="bg-vignette" format={(v) => `${Math.round(v * 100)}%`} />
    </ScrollView>
  );
}
