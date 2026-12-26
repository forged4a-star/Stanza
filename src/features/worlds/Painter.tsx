/** Paint a world (or Learn): ready-made backgrounds, your own colours, or a photo. Every change shows straight away. */
import { useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Pressable } from '../../ui/motion';
import { BACKGROUNDS, SCENES, type Background, type SceneId } from '../../core/worlds/background';
import { backgroundOf, dropPhoto, useBackgrounds } from '../../store/backgrounds';
import { Backdrop } from '../../ui/Backdrop';
import { BottomSheet } from '../../ui/BottomSheet';
import { fromHsl, isHex, toHsl } from '../../ui/color';
import { Button, Chip, Field, SectionTitle, Segmented, Slider } from '../../ui/kit';
import { font, space, ThemeScope, useIsDark, useTheme } from '../../ui/theme';
import { themeFromBackground } from '../../ui/themeEngine';
import { pickArt } from '../comics/art';

export function Painter({ scope, name, visible, onClose }: { scope: string; name: string; visible: boolean; onClose: () => void }) {
  return (
    <ThemeScope.Provider value={scope}>
      <BottomSheet visible={visible} onClose={onClose} title={`Paint ${name}`} height={0.55} light testID="painter">
        <Body scope={scope} />
      </BottomSheet>
    </ThemeScope.Provider>
  );
}

type Tab = Background['kind'];

function Body({ scope }: { scope: string }) {
  const t = useTheme();
  const dark = useIsDark();
  const { width } = useWindowDimensions();
  const bg = useBackgrounds((s) => backgroundOf(s.by, scope));
  const [tab, setTab] = useState<Tab>(bg.kind);
  const put = (next: Background, save = true) => {
    useBackgrounds.getState().set(scope, next, save);
    if (save && bg.kind === 'photo' && (next.kind !== 'photo' || next.photo !== bg.photo)) void dropPhoto(bg.photo);
  };
  const tile = Math.floor((Math.min(width, 760) - space.lg * 2 - space.sm * 3 - 4) / 4);
  const scene: SceneId | undefined = bg.kind === 'photo' ? undefined : (bg.scene ?? (bg.kind === 'preset' ? BACKGROUNDS.find((b) => b.id === bg.id)?.scene : 'none'));

  const addPhoto = async () => {
    const photo = await pickArt();
    if (photo) put({ kind: 'photo', photo, dim: 0.3 });
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space.lg }}>
        <Segmented
          value={tab}
          onChange={(v) => {
            setTab(v);
            // start from the colours on screen, so nothing jumps
            if (v === 'color' && bg.kind !== 'color') put({ kind: 'color', color: t.page.from, color2: t.page.to, scene });
          }}
          options={[
            { value: 'preset', label: 'Ready-made' },
            { value: 'color', label: 'Your colours' },
            { value: 'photo', label: 'Photo' },
          ]}
          testID="painter-tabs"
        />
      </View>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl, gap: space.md }} keyboardShouldPersistTaps="handled">
        {tab === 'preset' && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {BACKGROUNDS.map((b) => {
              const tt = themeFromBackground({ kind: 'preset', id: b.id }, dark);
              const on = bg.kind === 'preset' && bg.id === b.id;
              return (
                <Pressable key={b.id} onPress={() => put({ kind: 'preset', id: b.id })} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${b.name} background`} testID={`bg-${b.id}`} style={{ width: tile, gap: 4 }}>
                  <View style={{ height: tile * 1.35, borderRadius: t.r.md, overflow: 'hidden', borderWidth: on ? 3 : 1, borderColor: on ? t.accent : t.border }}>
                    <Backdrop t={tt} />
                  </View>
                  <Text style={{ color: on ? t.text : t.textDim, fontSize: font.tiny + 1, textAlign: 'center' }} numberOfLines={1}>
                    {b.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
        {tab === 'color' && bg.kind === 'color' && (
          <>
            <ColorSliders label="Top" value={bg.color} onChange={(color, save) => put({ ...bg, color }, save)} testID="bg-top" />
            <ColorSliders label="Bottom" value={bg.color2 ?? bg.color} onChange={(color2, save) => put({ ...bg, color2 }, save)} testID="bg-bottom" />
          </>
        )}
        {tab === 'photo' && (
          <>
            <Button icon="image-outline" kind={bg.kind === 'photo' ? 'plain' : 'primary'} title={bg.kind === 'photo' ? 'Choose another photo' : 'Choose a photo'} onPress={() => void addPhoto()} testID="bg-photo" />
            {bg.kind === 'photo' ? (
              <View>
                <Text style={{ color: t.text }}>How much it shows</Text>
                <Slider value={1 - bg.dim} onChange={(v) => put({ ...bg, dim: Math.round((1 - v) * 100) / 100 })} label="How much the photo shows" testID="bg-dim" />
              </View>
            ) : null}
            <Text style={{ color: t.textDim, fontSize: font.small }}>The photo is copied into Stanza and stays on this device. It is softened just enough that your words can always be read.</Text>
          </>
        )}
        {bg.kind !== 'photo' && tab !== 'photo' && (
          <View>
            <SectionTitle>Scene</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {SCENES.map((s) => (
                <Chip key={s.id} label={s.name} selected={scene === s.id} onPress={() => put({ ...bg, scene: s.id })} testID={`scene-${s.id}`} />
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function ColorSliders({ label, value, onChange, testID }: { label: string; value: string; onChange: (hex: string, save?: boolean) => void; testID: string }) {
  const t = useTheme();
  // hue is kept here: at black, white or grey the colour itself has none
  const [hsl, setHsl] = useState(() => toHsl(value));
  const [hex, setHex] = useState(value);
  const go = (next: [number, number, number]) => {
    setHsl(next);
    const c = fromHsl(...next);
    setHex(c);
    onChange(c);
  };
  const type = () => {
    const c = hex.startsWith('#') ? hex : `#${hex}`;
    if (!isHex(c) || c.length !== 7) return setHex(value);
    setHsl(toHsl(c));
    onChange(c.toLowerCase());
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: value, borderWidth: 1, borderColor: t.text }} />
        <Text style={{ color: t.text, flex: 1, fontSize: font.body, fontWeight: '700' }}>{label}</Text>
        <Field value={hex} onChangeText={setHex} onBlur={type} onSubmitEditing={type} autoCapitalize="none" autoCorrect={false} maxLength={7} accessibilityLabel={`${label} colour code`} testID={`${testID}-hex`} style={{ width: 110 }} />
      </View>
      <Slider value={hsl[0] / 360} onChange={(v) => go([v * 360, Math.max(hsl[1], 0.05), hsl[2]])} label={`${label} colour`} rainbow testID={`${testID}-hue`} />
      <Slider value={hsl[1]} onChange={(v) => go([hsl[0], v, hsl[2]])} label={`${label} strength`} testID={`${testID}-sat`} />
      <Slider value={hsl[2]} onChange={(v) => go([hsl[0], hsl[1], v])} label={`${label} brightness`} testID={`${testID}-light`} />
    </View>
  );
}
