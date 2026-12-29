/** Which lines go on the card, which words stand out, and how the words look. */
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../../ui/motion';
import { EMPHASIS, FONT_IDS, type Align, type EmphasisStyle, type FontId, type TextCase, type Vertical } from '../../../core/cards/spec';
import { MIN_SIZE } from '../../../core/cards/layout';
import { useCardStudio } from '../../../store/cardStudio';
import { Button, Chip, Row, ToggleRow } from '../../../ui/kit';
import { font, space, useTheme } from '../../../ui/theme';
import { ChipRow, ColourRow, Label, RangeSlider } from './parts';

const FONT_NAMES: Record<FontId, string> = { sans: 'Sans', serif: 'Serif', display: 'Display', hand: 'Handwritten', mono: 'Typewriter', grotesk: 'Grotesk', system: 'System' };
const EMPH_NAMES: Record<EmphasisStyle, string> = { colour: 'Colour', marker: 'Marker', underline: 'Underline', box: 'Box', bold: 'Bold' };

export function TextPanel() {
  const t = useTheme();
  const spec = useCardStudio((s) => s.spec);
  const content = useCardStudio((s) => s.content);
  const sections = useCardStudio((s) => s.sections);
  const st = useCardStudio.getState;
  const [picking, setPicking] = useState(false);
  const tx = spec.text;
  const shown = content.lineIds.map((id) => content.lines.find((l) => l.id === id)).filter((l): l is NonNullable<typeof l> => !!l);

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
      <Row style={{ marginTop: space.sm }}>
        <Text style={{ flex: 1, color: t.text, fontSize: font.body }}>
          {shown.length} {shown.length === 1 ? 'line' : 'lines'}
          {content.sectionLabel ? ` from ${content.sectionLabel}` : ''}
        </Text>
        <Button compact icon="list-outline" title={picking ? 'Done' : 'Choose lines'} onPress={() => setPicking(!picking)} testID="pick-lines" />
      </Row>
      {picking && (
        <View>
          <Label>Use a whole part</Label>
          <ChipRow options={sections.map((s, i) => ({ value: String(i), label: s.name }))} value={null} onChange={(i) => st().useSection(sections[Number(i)].id)} prefix="use-section" />
          <Label>Or tick lines</Label>
          {content.lines.map((l, i) => {
            const on = content.lineIds.includes(l.id);
            return (
              <Pressable key={l.id} onPress={() => st().toggleLine(l.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} testID={`card-line-${i}`} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: space.sm }}>
                <Text style={{ color: on ? t.accent : t.textDim, fontSize: 18 }}>{on ? '☑' : '☐'}</Text>
                <Text style={{ flex: 1, color: on ? t.text : t.textDim }} numberOfLines={1}>
                  {l.text}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <Label>Make words stand out (tap them)</Label>
      <ChipRow options={EMPHASIS.map((e) => ({ value: e, label: EMPH_NAMES[e] }))} value={spec.emphasis.style} onChange={(v) => st().set('emphasis', { style: v })} prefix="emph" />
      <View style={{ marginTop: space.sm, gap: 4 }}>
        {shown.map((l, li) => (
          <Row key={l.id} style={{ flexWrap: 'wrap', gap: 4 }}>
            {l.text
              .trim()
              .split(/\s+/)
              .map((w, wi) => {
                const on = content.highlights.includes(`${l.id}:${wi}`);
                return (
                  <Pressable
                    key={wi}
                    onPress={() => st().toggleHighlight(l.id, wi)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    testID={`word-${li}-${wi}`}
                    style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: on ? spec.emphasis.colour : t.surface2 }}
                  >
                    <Text style={{ color: on ? '#fff' : t.text, fontSize: font.small + 1 }}>{w}</Text>
                  </Pressable>
                );
              })}
          </Row>
        ))}
      </View>
      <ColourRow label="Stand-out colour" value={spec.emphasis.colour} onChange={(c) => st().set('emphasis', { colour: c })} testID="emph-colour" />

      <Label>Font</Label>
      <ChipRow options={FONT_IDS.map((f) => ({ value: f, label: FONT_NAMES[f] }))} value={tx.font} onChange={(v) => st().set('text', { font: v })} prefix="font" />
      <Label>Weight</Label>
      <ChipRow options={[{ value: '1', label: 'Regular' }, { value: '2', label: 'Medium' }, { value: '3', label: 'Bold' }]} value={String(tx.weight)} onChange={(v) => st().set('text', { weight: Number(v) as 1 | 2 | 3 })} prefix="weight" />
      <Label>Letters</Label>
      <ChipRow options={(['asis', 'upper', 'lower', 'title'] as TextCase[]).map((c) => ({ value: c, label: { asis: 'As written', upper: 'UPPER', lower: 'lower', title: 'Title Case' }[c] }))} value={tx.case} onChange={(v) => st().set('text', { case: v })} prefix="case" />
      <Label>Line up</Label>
      <ChipRow options={(['left', 'center', 'right'] as Align[]).map((a) => ({ value: a, label: { left: 'Left', center: 'Centre', right: 'Right' }[a] }))} value={tx.align} onChange={(v) => st().set('text', { align: v })} prefix="align" />
      <View style={{ height: space.xs }} />
      <ChipRow options={(['top', 'middle', 'bottom'] as Vertical[]).map((a) => ({ value: a, label: { top: 'Top', middle: 'Middle', bottom: 'Bottom' }[a] }))} value={tx.vertical} onChange={(v) => st().set('text', { vertical: v })} prefix="vertical" />

      <Label>Size</Label>
      <Row style={{ gap: space.xs }}>
        <Chip label="Fit to the card" selected={tx.size === 'auto'} onPress={() => st().set('text', { size: 'auto' })} testID="size-auto" />
        <Chip label="Fixed" selected={tx.size !== 'auto'} onPress={() => tx.size === 'auto' && st().set('text', { size: 64 })} testID="size-fixed" />
      </Row>
      {tx.size !== 'auto' && <RangeSlider label="Text size" value={tx.size} min={MIN_SIZE} max={120} onChange={(v) => st().set('text', { size: Math.round(v) }, { live: true })} testID="size-slider" format={(v) => `${Math.round(v)}`} />}
      <RangeSlider label="Line spacing" value={tx.lineSpacing} min={0.9} max={2.2} onChange={(v) => st().set('text', { lineSpacing: Math.round(v * 100) / 100 }, { live: true })} testID="line-spacing" />
      <RangeSlider label="Letter spacing" value={tx.letterSpacing} min={-0.05} max={0.4} onChange={(v) => st().set('text', { letterSpacing: Math.round(v * 100) / 100 }, { live: true })} testID="letter-spacing" />
      <ColourRow label="Text colour" value={tx.colour} onChange={(c) => st().set('text', { colour: c })} testID="text-colour" />
      <ToggleRow label="Show chords over the words" value={tx.chords} onChange={(v) => st().set('text', { chords: v })} testID="chords" />
      {tx.chords && <ColourRow label="Chord colour" value={tx.chordColour} onChange={(c) => st().set('text', { chordColour: c })} testID="chord-colour" />}
    </ScrollView>
  );
}
