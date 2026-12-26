/** Small shared pieces of the Card Studio panels. */
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { Pressable } from '../../../ui/motion';
import { isColour } from '../../../core/cards/spec';
import { Chip, Row, Slider } from '../../../ui/kit';
import { font, space, useTheme } from '../../../ui/theme';

export const SWATCHES = ['#ffffff', '#f7f3ea', '#e8e8e8', '#9a9a9a', '#4a4a4a', '#141414', '#000000', '#b4722a', '#e0a458', '#f2c94c', '#ff5f6d', '#c8321f', '#ff2bd6', '#8a63d2', '#2f6fde', '#00e5ff', '#0b7350', '#6fcf97', '#39ff14', '#7d7466'];

/** A heading inside a panel. */
export function Label({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: space.md, marginBottom: space.xs }}>{children}</Text>;
}

/** A row of chips that scrolls sideways when it does not fit. */
export function ChipRow<T extends string | number>({ options, value, onChange, prefix }: { options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; prefix: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <Row style={{ gap: space.xs, paddingRight: space.lg }}>
        {options.map((o) => (
          <Chip key={String(o.value)} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} testID={`${prefix}-${o.value}`} />
        ))}
      </Row>
    </ScrollView>
  );
}

/** Pick a colour: handy swatches, the current one, or type a hex code. */
export function ColourRow({ label, value, onChange, testID, extra = [] }: { label: string; value: string; onChange: (c: string) => void; testID: string; extra?: string[] }) {
  const t = useTheme();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const list = [...new Set([value, ...extra, ...SWATCHES].filter(isColour))];
  return (
    <View>
      <Label>{label}</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Row style={{ gap: space.xs, paddingRight: space.lg }}>
          {list.map((c, i) => {
            const on = c.toLowerCase() === value.toLowerCase();
            return (
              <Pressable
                key={c}
                onPress={() => onChange(c)}
                accessibilityRole="button"
                accessibilityLabel={`Colour ${c}`}
                accessibilityState={{ selected: on }}
                testID={`${testID}-${i}`}
                style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: on ? 3 : 1, borderColor: on ? t.accent : t.border }}
              />
            );
          })}
          <TextInput
            value={text}
            onChangeText={setText}
            onEndEditing={() => (isColour(text.trim()) ? onChange(text.trim()) : setText(value))}
            onBlur={() => (isColour(text.trim()) ? onChange(text.trim()) : setText(value))}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="#hex"
            placeholderTextColor={t.textDim}
            testID={`${testID}-hex`}
            style={{ width: 96, height: 34, borderRadius: 8, borderWidth: 1, borderColor: t.border, color: t.text, paddingHorizontal: 8, fontSize: font.small }}
          />
        </Row>
      </ScrollView>
    </View>
  );
}

/** A slider over a number range. */
export function RangeSlider({ label, value, min, max, onChange, testID, format }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; testID: string; format?: (v: number) => string }) {
  const t = useTheme();
  return (
    <View style={{ marginTop: space.sm }}>
      <Text style={{ color: t.textDim, fontSize: font.small }}>
        {label}: {format ? format(value) : Math.round(value * 100) / 100}
      </Text>
      <Slider label={label} value={(value - min) / (max - min)} onChange={(f) => onChange(min + f * (max - min))} testID={testID} />
    </View>
  );
}
