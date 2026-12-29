/** A small picture of a preset with the writer's own words, drawn lazily from the same scene as the card. */
import { memo, useMemo } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../../../ui/motion';
import type { Preset } from '../../../core/cards/presets';
import { layoutCard } from '../../../core/cards/layout';
import { buildScene } from '../../../core/cards/scene';
import { SHAPE_HEIGHT, type CardContent } from '../../../core/cards/spec';
import { Icon } from '../../../ui/kit';
import { font, useTheme } from '../../../ui/theme';
import { SceneSvg } from '../SceneSvg';

const cache = new Map<string, ReturnType<typeof buildScene>>();

function opsFor(p: Preset, sample: CardContent, key: string) {
  const k = `${p.id}|${key}`;
  let ops = cache.get(k);
  if (!ops) {
    if (cache.size > 600) cache.clear();
    ops = buildScene(p.spec, sample, layoutCard(p.spec, sample));
    cache.set(k, ops);
  }
  return ops;
}

export const Thumb = memo(function Thumb({ preset, sample, sampleKey, width, selected, fav, onPick, onFav }: { preset: Preset; sample: CardContent; sampleKey: string; width: number; selected: boolean; fav: boolean; onPick: (id: string) => void; onFav: (id: string) => void }) {
  const t = useTheme();
  const ops = useMemo(() => opsFor(preset, sample, sampleKey), [preset, sample, sampleKey]);
  const h = SHAPE_HEIGHT[preset.spec.canvas.shape];
  const scale = width / 1080;
  return (
    <View style={{ width, marginBottom: 10 }}>
      <Pressable
        onPress={() => onPick(preset.id)}
        accessibilityRole="button"
        accessibilityLabel={`${preset.name}, ${preset.category}`}
        accessibilityState={{ selected }}
        testID={`preset-${preset.id}`}
        style={{ borderRadius: 8, overflow: 'hidden', borderWidth: selected ? 3 : 1, borderColor: selected ? t.accent : t.border }}
      >
        <View pointerEvents="none">
          <SceneSvg ops={ops} width={1080} height={h} scale={scale} />
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
        <Text style={{ flex: 1, color: t.textDim, fontSize: font.small - 2 }} numberOfLines={1}>
          {preset.name.split(' · ')[1] ?? preset.name}
        </Text>
        <Pressable onPress={() => onFav(preset.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={fav ? 'Remove from favourites' : 'Add to favourites'} testID={`fav-${preset.id}`}>
          <Icon name={fav ? 'heart' : 'heart-outline'} size={16} color={fav ? t.accent : t.textDim} />
        </Pressable>
      </View>
    </View>
  );
});
