/**
 * Home: a greeting, then the writer's blocks in their order. "Edit" turns
 * every block into a row of controls (move, size, hide), shows hidden ones,
 * and offers whole layouts.
 */
import { Pressable, ScrollView, Text, View } from 'react-native';
import { PresetNote } from '../worlds/PresetNote';
import { router } from 'expo-router';
import { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BLOCK_INFO, HOME_PRESETS, DEFAULT_HOME, moveBlock, sizeBlock, toggleBlock, type BlockKind, type HomeLayout } from '../../core/home/blocks';
import { useSettings } from '../../store/settings';
import { AppNav } from '../../ui/AppNav';
import { Button, Chip, Icon, IconButton, Row, cardStyle, pageStyle } from '../../ui/kit';
import { useWorldId } from '../../store/world';
import { useWorld } from '../worlds/useWorld';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { HomeBlock } from './blocks';
import { useHomeData } from './useHomeData';

const greeting = (d = new Date()) => {
  const h = d.getHours();
  return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export function HomeScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const layout = useSettings((s) => s.home);
  const { data } = useHomeData();
  const worldId = useWorldId();
  const { world } = useWorld(worldId);
  const [editing, setEditing] = useState(false);
  const save = (l: HomeLayout) => useSettings.getState().set({ home: l });
  const shown = layout.filter((b) => !b.hidden);
  const hidden = layout.filter((b) => b.hidden);

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="home">
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl, maxWidth: 760, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <Row style={{ marginTop: space.sm, marginBottom: space.md, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={[{ color: t.text }, displayText(t, 26)]} accessibilityRole="header" numberOfLines={1}>
              {greeting()}
            </Text>
            <Pressable onPress={() => router.push(`/world/${worldId}`)} accessibilityRole="button" accessibilityLabel={`World: ${world?.name ?? ''}. Switch workspace or world`} testID="home-world" hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginBottom: 2 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: world?.kind === 'open' ? t.textFaint : world?.color || t.accent }} />
              <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700' }} numberOfLines={1}>
                {world?.name ?? ' '}
              </Text>
              <Icon name="swap-horizontal" size={14} color={t.textDim} />
            </Pressable>
            <Text style={{ color: t.textDim, fontSize: font.small }}>
              {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
              {data.loaded ? ` · ${data.songs.length} ${data.songs.length === 1 ? 'song' : 'songs'}` : ''}
            </Text>
          </View>
          {editing ? (
            <Button compact kind="primary" icon="checkmark" title="Done" onPress={() => setEditing(false)} testID="home-done" />
          ) : (
            <>
              <IconButton icon="options-outline" label="Arrange Home" onPress={() => setEditing(true)} testID="home-edit" />
              <IconButton icon="color-palette-outline" label="Look and feel" onPress={() => router.push('/appearance')} testID="home-appearance" />
              <IconButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} testID="home-settings" />
            </>
          )}
        </Row>

        <PresetNote style={{ marginBottom: space.md }} />

        {editing && (
          <View style={{ marginBottom: space.lg }}>
            <Text style={{ color: t.textDim, fontSize: font.small, marginBottom: space.xs }}>Start from a layout, then move, resize or hide blocks.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Row style={{ gap: space.xs }}>
                {HOME_PRESETS.map((p) => (
                  <Chip key={p.id} label={p.name} onPress={() => save(p.layout)} testID={`home-preset-${p.id}`} />
                ))}
                <Chip label="Reset" onPress={() => save(DEFAULT_HOME)} testID="home-reset" />
              </Row>
            </ScrollView>
          </View>
        )}

        {!data.loaded
          ? null
          : shown.map((b, i) =>
              editing ? (
                <EditRow key={b.kind} kind={b.kind} large={b.size === 'large'} first={i === 0} last={i === shown.length - 1} layout={layout} save={save} />
              ) : (
                <HomeBlock key={b.kind} kind={b.kind} size={b.size} data={data} />
              )
            )}

        {editing && hidden.length > 0 && (
          <>
            <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700', marginTop: space.md, marginBottom: space.xs, textTransform: 'uppercase' }}>Hidden</Text>
            {hidden.map((b) => (
              <View key={b.kind} testID={`block-hidden-${b.kind}`} style={[cardStyle(t, { padded: true }), { borderRadius: t.r.md, marginBottom: space.xs, flexDirection: 'row', alignItems: 'center', opacity: 0.85 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontWeight: '600' }}>{BLOCK_INFO[b.kind].name}</Text>
                  <Text style={{ color: t.textDim, fontSize: font.small }}>{BLOCK_INFO[b.kind].blurb}</Text>
                </View>
                <Button compact icon="eye-outline" title="Show" onPress={() => save(toggleBlock(layout, b.kind))} testID={`block-hide-${b.kind}`} />
              </View>
            ))}
          </>
        )}
      </ScrollView>
      <AppNav active="home" />
    </View>
  );
}

function EditRow({ kind, large, first, last, layout, save }: { kind: BlockKind; large: boolean; first: boolean; last: boolean; layout: HomeLayout; save: (l: HomeLayout) => void }) {
  const t = useTheme();
  const info = BLOCK_INFO[kind];
  return (
    <Pressable testID={`block-${kind}`} style={[cardStyle(t, { padded: true }), { borderRadius: t.r.md, marginBottom: space.sm, flexDirection: 'row', alignItems: 'center' }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontWeight: '600' }}>{info.name}</Text>
        <Text style={{ color: t.textDim, fontSize: font.small }}>{info.blurb}</Text>
      </View>
      <IconButton icon="arrow-up" label={`Move ${info.name} up`} disabled={first} onPress={() => save(moveBlock(layout, kind, -1))} testID={`block-up-${kind}`} />
      <IconButton icon="arrow-down" label={`Move ${info.name} down`} disabled={last} onPress={() => save(moveBlock(layout, kind, 1))} testID={`block-down-${kind}`} />
      {info.sizes && <IconButton icon={large ? 'contract-outline' : 'expand-outline'} label={large ? 'Make it smaller' : 'Make it bigger'} active={large} onPress={() => save(sizeBlock(layout, kind))} testID={`block-size-${kind}`} />}
      <IconButton icon="eye-off-outline" label={`Hide ${info.name}`} onPress={() => save(toggleBlock(layout, kind))} testID={`block-hide-${kind}`} />
    </Pressable>
  );
}
