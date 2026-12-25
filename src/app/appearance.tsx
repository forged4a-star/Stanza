/**
 * Appearance: everything about how the app looks, in one place. The background
 * belongs to each world; light or dark, accent, type, rhyme colours and which
 * tools show are for the whole app. A preview at the top shows every change.
 */
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SLOT_IDS, defaultModules, everythingSlot } from '../core/ui/modules';
import { LIB_VIEWS } from '../core/library/view';
import { LEARN_SCOPE } from '../core/worlds/background';
import { getDb } from '../db/client';
import { listWorlds } from '../db/worlds';
import { Painter } from '../features/worlds/Painter';
import { useSettings } from '../store/settings';
import { useWorldId } from '../store/world';
import { Backdrop } from '../ui/Backdrop';
import { alpha, fromHsl, isHex, toHsl } from '../ui/color';
import { FONT_FAMILIES, FONT_ORDER, type FontKey } from '../ui/fontFamilies';
import { Button, Chip, Field, Icon, IconButton, Row, SectionTitle, Segmented, Slider, Toggle, cardStyle, pageStyle } from '../ui/kit';
import { ModuleEditor } from '../ui/modules';
import { displayText, font, space, TAP, ThemeScope, useIsDark, useTheme } from '../ui/theme';
import { LINE_SPACING, LYRIC_SIZE } from '../ui/themeEngine';
import { ACCENT_SWATCHES } from '../ui/tweaks';

export default function Appearance() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const s = useSettings();
  const dark = useIsDark();
  const worldId = useWorldId();
  const c = s.custom;
  const lyricSize = c.lyricSize ?? LYRIC_SIZE.default;
  const spacing = c.lineSpacing ?? LINE_SPACING.default;
  const [hex, setHex] = useState(t.accent);
  useEffect(() => setHex(t.accent), [t.accent]);
  const [places, setPlaces] = useState<{ id: string; name: string }[]>([]);
  const [painting, setPainting] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    void getDb()
      .then(listWorlds)
      .then((w) => setPlaces([...w.sort((a, b) => Number(b.id === worldId) - Number(a.id === worldId)), { id: LEARN_SCOPE, name: 'Learn' }]));
  }, [worldId]);

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]}>
      <Row style={{ minHeight: TAP + 8, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} testID="appearance-back" />
        <Text style={[{ color: t.text, flex: 1 }, displayText(t, 28)]} accessibilityRole="header">
          Appearance
        </Text>
        <Button compact kind="ghost" title="Reset" disabled={!Object.keys(c).length} onPress={() => s.resetCustom()} testID="appearance-reset" />
      </Row>

      <Preview />

      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 80 + insets.bottom, gap: space.sm }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" testID="appearance-scroll">
        <SectionTitle>Backgrounds</SectionTitle>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.lg }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg }}>
          {places.map((p) => (
            <ThemeScope.Provider key={p.id} value={p.id}>
              <PlaceTile name={p.name} onPress={() => setPainting(p)} testID={`paint-${p.id}`} />
            </ThemeScope.Provider>
          ))}
        </ScrollView>

        <SectionTitle>Light or dark</SectionTitle>
        <Segmented
          value={s.theme}
          onChange={(v) => s.set({ theme: v })}
          options={[
            { value: 'system', label: 'Follow phone' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          testID="appearance-mode"
        />
        <Text style={{ color: t.textDim, fontSize: font.small }}>Ready-made backgrounds and photos have both. Your own colours stay as you picked them.</Text>

        <SectionTitle>Accent colour</SectionTitle>
        <Row style={{ flexWrap: 'wrap', gap: 10 }}>
          <Swatch color={t.accent} label="Each background's own colour" selected={!c.accent} onPress={() => s.setCustom({ accent: undefined })} testID="accent-look" own />
          {ACCENT_SWATCHES.map((a) => (
            <Swatch key={a} color={a} label={`Accent ${a}`} selected={c.accent === a} onPress={() => s.setCustom({ accent: a })} testID={`accent-${a.slice(1)}`} />
          ))}
        </Row>
        <Slider value={toHsl(t.accent)[0] / 360} onChange={(v) => s.setCustom({ accent: fromHsl(v * 360, 0.82, dark ? 0.64 : 0.46) })} label="Accent hue" rainbow testID="accent-hue" />
        <Field
          label="Or type a colour"
          value={hex}
          onChangeText={setHex}
          onBlur={() => (isHex(hex) ? s.setCustom({ accent: hex }) : setHex(t.accent))}
          onSubmitEditing={() => isHex(hex) && s.setCustom({ accent: hex })}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={7}
          testID="accent-hex"
        />

        <SectionTitle>Lyric typeface</SectionTitle>
        <FontPicker value={c.lyricFont ?? 'sans'} onPick={(k) => s.setCustom({ lyricFont: k })} testPrefix="font-lyric" sample="I walked along the river" />
        <LabelRow label="Size" value={`${lyricSize}`} />
        <Slider value={(lyricSize - LYRIC_SIZE.min) / (LYRIC_SIZE.max - LYRIC_SIZE.min)} onChange={(v) => s.setCustom({ lyricSize: Math.round(LYRIC_SIZE.min + v * (LYRIC_SIZE.max - LYRIC_SIZE.min)) })} label="Lyric size" testID="lyric-size" />
        <LabelRow label="Line spacing" value={`${spacing.toFixed(2)}×`} />
        <Slider value={(spacing - LINE_SPACING.min) / (LINE_SPACING.max - LINE_SPACING.min)} onChange={(v) => s.setCustom({ lineSpacing: Math.round((LINE_SPACING.min + v * (LINE_SPACING.max - LINE_SPACING.min)) * 20) / 20 })} label="Line spacing" testID="line-spacing" />

        <SectionTitle>Heading typeface</SectionTitle>
        <FontPicker value={c.displayFont ?? 'grotesk'} onPick={(k) => s.setCustom({ displayFont: k })} testPrefix="font-display" sample="Your songs" bold />

        <SectionTitle>Rhyme highlight colours</SectionTitle>
        <Segmented
          value={s.palette}
          onChange={(v) => s.set({ palette: v })}
          options={[
            { value: 'calm', label: 'Calm' },
            { value: 'vivid', label: 'Vivid' },
            { value: 'colorblind', label: 'Colour-blind safe' },
          ]}
          testID="appearance-palette"
        />

        <SectionTitle>Open the app on</SectionTitle>
        <Segmented
          value={s.openOn}
          onChange={(v) => s.set({ openOn: v })}
          options={[
            { value: 'worlds', label: 'Your worlds' },
            { value: 'world', label: 'Last world' },
            { value: 'song', label: 'Last song' },
          ]}
          testID="open-on"
        />

        <SectionTitle>Song list opens as</SectionTitle>
        <Row style={{ gap: space.xs, flexWrap: 'wrap' }}>
          {LIB_VIEWS.map((v) => (
            <Chip key={v} label={v[0].toUpperCase() + v.slice(1)} selected={s.library.view === v} onPress={() => s.set({ library: { ...s.library, view: v } })} testID={`lib-default-${v}`} />
          ))}
        </Row>

        <SectionTitle>Which tools show</SectionTitle>
        <Text style={{ color: t.textDim, fontSize: font.small }}>Choose what each screen shows and in what order. Anything you turn off is one tap away under that screen's "More".</Text>
        <Row style={{ flexWrap: 'wrap' }}>
          <Button compact title="Only the essentials" onPress={() => s.set({ modules: defaultModules() })} testID="calm-all" />
          <Button compact title="Show everything" onPress={() => s.set({ modules: Object.fromEntries(SLOT_IDS.map((x) => [x, everythingSlot(x)])) as ReturnType<typeof defaultModules> })} testID="all-all" />
        </Row>
        <ModuleEditor slots={SLOT_IDS} />
      </ScrollView>
      {painting && <Painter scope={painting.id} name={painting.name} visible onClose={() => setPainting(null)} />}
    </View>
  );
}

function PlaceTile({ name, onPress, testID }: { name: string; onPress: () => void; testID: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Paint ${name}`} testID={testID} style={{ width: 112, height: 150, borderRadius: t.r.lg, overflow: 'hidden', borderWidth: 1, borderColor: t.border }}>
      <Backdrop t={t} />
      <View style={{ flex: 1, justifyContent: 'space-between', padding: space.md }}>
        <Icon name="color-fill-outline" size={18} color={t.accent} />
        <Text style={[{ color: t.text }, displayText(t, 17)]} numberOfLines={3}>
          {name}
        </Text>
      </View>
    </Pressable>
  );
}

/** A small page that shows the current type and colours: heading, lyrics with a highlight, and the controls. */
function Preview() {
  const t = useTheme();
  const ly = { fontFamily: t.lyric.fontFamily, fontSize: t.lyric.fontSize, lineHeight: t.lyric.lineHeight };
  return (
    <View style={[cardStyle(t), { marginHorizontal: space.lg, marginBottom: space.sm, padding: t.sp(space.md), borderRadius: t.r.lg }]} testID="look-preview">
      <Row>
        <Text style={[{ color: t.text, flex: 1 }, displayText(t, 20)]} numberOfLines={1} testID="preview-title">
          Rivers in Winter
        </Text>
        <View style={{ backgroundColor: alpha(t.accent, 0.14), borderRadius: t.r.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
          <Text style={{ color: t.chord, fontSize: font.small - 1, fontWeight: '700', letterSpacing: 0.9 }}>VERSE</Text>
        </View>
      </Row>
      <Text style={[ly, { color: t.text, marginTop: 4 }]} numberOfLines={1} testID="preview-lyric">
        Down by the river, in the <Text style={{ backgroundColor: t.palette[0], borderRadius: 3 }}>rain</Text>
      </Text>
      <Text style={{ color: t.chord, fontWeight: '700', fontSize: font.small, marginTop: 2 }}>Am     F     C</Text>
      <Row style={{ marginTop: t.sp(space.sm) }}>
        <Pressable style={{ borderRadius: t.r.md, paddingHorizontal: t.sp(16), minHeight: t.sp(36), alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent }} accessibilityRole="button" accessibilityLabel="Sample button" testID="preview-record">
          <Text style={{ color: t.accentText, fontWeight: '700' }}>Record</Text>
        </Pressable>
        <View style={{ borderRadius: t.r.pill, borderWidth: 1, borderColor: alpha(t.accent, 0.7), backgroundColor: alpha(t.accent, 0.15), paddingHorizontal: 12, minHeight: t.sp(32), justifyContent: 'center' }}>
          <Text style={{ color: t.text, fontWeight: '700', fontSize: font.small + 1 }}>Chip</Text>
        </View>
        <View style={{ flex: 1 }} />
        <Toggle value />
      </Row>
    </View>
  );
}

function Swatch({ color, label, selected, onPress, testID, own }: { color: string; label: string; selected: boolean; onPress: () => void; testID: string; own?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={label} testID={testID} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: selected ? t.text : 'transparent' }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: color, borderWidth: own ? 2 : 0, borderColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
        {own && <Icon name="sparkles" size={13} color={alpha('#000000', 0.55)} />}
      </View>
    </Pressable>
  );
}

function LabelRow({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: space.xs }}>
      <Text style={{ color: t.text, fontSize: font.body }}>{label}</Text>
      <Text style={{ color: t.textDim, fontSize: font.body }}>{value}</Text>
    </Row>
  );
}

/** Each choice is drawn in its own typeface, so you pick by looking. */
function FontPicker({ value, onPick, testPrefix, sample, bold }: { value: FontKey; onPick: (k: FontKey) => void; testPrefix: string; sample: string; bold?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {FONT_ORDER.map((k) => {
        const f = FONT_FAMILIES[k];
        const on = k === value;
        return (
          <Pressable
            key={k}
            onPress={() => onPick(k)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${f.label} typeface`}
            testID={`${testPrefix}-${k}`}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: t.r.md, borderWidth: on ? 2 : 1, borderColor: on ? t.accent : t.border, backgroundColor: on ? alpha(t.accent, 0.12) : 'transparent', minWidth: 96 }}
          >
            <Text style={{ color: t.text, fontFamily: bold ? f.bold : f.regular, fontSize: 17 * (f.scale > 1 ? 1.1 : 1), fontWeight: f.regular ? 'normal' : bold ? '700' : '400' }} numberOfLines={1}>
              {sample.split(' ').slice(0, 2).join(' ')}
            </Text>
            <Text style={{ color: t.textDim, fontSize: font.tiny + 1, marginTop: 1 }}>{f.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
