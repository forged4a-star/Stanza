/** The world chooser: the first thing the app shows. Open World is always first. */
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { countsLabel, openedLabel } from '../core/worlds/format';
import { getDb } from '../db/client';
import { createWorld, listWorlds, type WorldSummary } from '../db/worlds';
import { WorldEditor } from '../features/worlds/WorldEditor';
import { Poster } from '../features/worlds/Poster';
import { LEGACY_PRESET } from '../ui/presets';
import { useSettings } from '../store/settings';
import { Button, Icon, IconButton, Row, ToggleRow, cardStyle, pageStyle } from '../ui/kit';
import { displayText, font, space, useTheme, type Theme } from '../ui/theme';

export default function Worlds() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const skip = useSettings((s) => s.skipChooser);
  const current = useSettings((s) => s.world);
  const [worlds, setWorlds] = useState<WorldSummary[] | null>(null);
  const [making, setMaking] = useState(false);
  const load = useCallback(async () => setWorlds(await listWorlds(await getDb())), []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  const cols = width >= 700 ? 2 : 1;
  const open = (id: string) => router.push(`/world/${id}`);

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="worlds-page">
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl, gap: space.md, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
        <Row style={{ alignItems: 'center', marginBottom: space.xs }}>
          <View style={{ flex: 1 }}>
            <Text style={[{ color: t.text }, displayText(t, 28)]} accessibilityRole="header">
              Choose a world
            </Text>
            <Text style={{ color: t.textDim, fontSize: font.small }}>Each world keeps its songs, story, comics and characters together.</Text>
          </View>
          <IconButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} testID="worlds-settings" />
        </Row>

        <PresetNote />

        {t.preset.layout.worlds === 'posters' ? (
          <PosterGrid t={t} worlds={worlds ?? []} current={current} wide={width >= 700} onOpen={open} />
        ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          {(worlds ?? []).map((w) => (
            <Pressable
              key={w.id}
              onPress={() => open(w.id)}
              accessibilityRole="button"
              accessibilityLabel={`${w.name}. ${countsLabel(w)}`}
              testID={`world-card-${w.id}`}
              style={({ pressed }) => [cardStyle(t, { padded: false }), { width: cols === 2 ? '48.8%' : '100%', overflow: 'hidden' }, pressed && { opacity: 0.85 }]}
            >
              <View style={{ height: 8, backgroundColor: w.kind === 'open' ? t.textFaint : w.color || t.accent }} />
              <View style={{ padding: space.lg, gap: 4 }}>
                <Row style={{ alignItems: 'center' }}>
                  <Icon name={w.kind === 'open' ? 'planet-outline' : 'globe-outline'} size={22} color={w.kind === 'open' ? t.textDim : w.color || t.accent} />
                  <Text style={[{ flex: 1, color: t.text }, displayText(t, 21)]} numberOfLines={1}>
                    {w.name}
                  </Text>
                  {w.id === current && <Text style={{ color: t.accent, fontSize: font.small, fontWeight: '700' }}>Last used</Text>}
                </Row>
                <Text style={{ color: t.textDim, fontSize: font.small }} numberOfLines={2}>
                  {w.kind === 'open' ? 'Loose drafts, ideas and stories that belong to no project.' : w.notes || countsLabel(w)}
                </Text>
                <Text style={{ color: t.textFaint, fontSize: font.small }}>
                  {countsLabel(w)}
                  {w.kind === 'open' ? '' : ` · ${openedLabel(w.openedAt)}`}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
        )}

        <Button icon="add" title="New world" onPress={() => setMaking(true)} testID="new-world" />
        <ToggleRow label="Open straight into the last world" hint="Skip this screen when the app starts. You can switch worlds from Home." value={skip} onChange={(v) => useSettings.getState().set({ skipChooser: v })} testID="skip-chooser" />
      </ScrollView>

      <WorldEditor
        visible={making}
        world={null}
        onClose={() => setMaking(false)}
        onSave={async (d) => {
          const w = await createWorld(await getDb(), d);
          setMaking(false);
          void load();
          open(w.id);
        }}
      />
    </View>
  );
}

/** Poster layout: the world you were in last as a big poster, the rest two to a row. */
function PosterGrid({ t, worlds, current, wide, onOpen }: { t: Theme; worlds: WorldSummary[]; current: string; wide: boolean; onOpen: (id: string) => void }) {
  const lead = worlds.find((w) => w.id === current) ?? worlds[0];
  const rest = worlds.filter((w) => w !== lead);
  const label = { color: t.textDim, fontSize: font.tiny + 1, letterSpacing: 1.2, textTransform: 'uppercase' as const, ...(t.preset.labelFont ? { fontFamily: t.preset.labelFont } : { fontWeight: '700' as const }) };
  const tile = (w: WorldSummary, big: boolean) => (
    <Pressable
      key={w.id}
      onPress={() => onOpen(w.id)}
      accessibilityRole="button"
      accessibilityLabel={`${w.name}. ${countsLabel(w)}`}
      testID={`world-card-${w.id}`}
      style={({ pressed }) => [{ width: big ? '100%' : wide ? '32%' : '48.4%', borderWidth: t.preset.line, borderColor: t.border, borderRadius: t.r.lg, overflow: 'hidden' }, pressed && { opacity: 0.85 }]}
    >
      <Poster t={t} color={w.kind === 'open' ? null : w.color || t.accent} style={{ height: big ? 190 : 132, padding: space.md, justifyContent: 'flex-end' }}>
        {big && <Text style={[label, { color: t.accent, marginBottom: 4 }]}>{w.id === current ? 'Continue' : 'Start here'}</Text>}
        <Text style={[{ color: t.text }, displayText(t, big ? 30 : 19)]} numberOfLines={2}>
          {w.name}
        </Text>
      </Poster>
      <View style={{ paddingHorizontal: space.md, paddingVertical: space.sm, backgroundColor: t.surface, gap: 2 }}>
        <Text style={label} numberOfLines={1}>
          {countsLabel(w)}
        </Text>
        {big && <Text style={{ color: t.textFaint, fontSize: font.small }}>{w.kind === 'open' ? 'Loose drafts and ideas that belong to no project.' : openedLabel(w.openedAt)}</Text>}
      </View>
    </Pressable>
  );
  if (!lead) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'space-between' }}>
      {tile(lead, true)}
      {rest.map((w) => tile(w, false))}
      {!wide && rest.length % 2 === 1 && <View style={{ width: '48.4%' }} />}
    </View>
  );
}

/** Once, after the update: say where the old interface went. */
function PresetNote() {
  const t = useTheme();
  const seen = useSettings((s) => s.presetNoteSeen);
  if (seen || t.preset.legacy) return null;
  const done = (patch: object = {}) => useSettings.getState().set({ presetNoteSeen: true, ...patch });
  return (
    <View testID="preset-note" style={[cardStyle(t, { padded: true }), { gap: space.sm, borderColor: t.accent }]}>
      <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700' }}>New look</Text>
      <Text style={{ color: t.textDim, fontSize: font.small }}>Prefer the old one? Settings → Interface style → Legacy. Every style we designed is there too.</Text>
      <Row style={{ gap: space.sm }}>
        <Button compact kind="primary" title="Got it" onPress={() => done()} testID="preset-note-ok" />
        <Button compact title="Use Legacy" onPress={() => done({ preset: LEGACY_PRESET })} testID="preset-note-legacy" />
        <Button compact kind="ghost" title="See styles" onPress={() => (done(), router.push('/style'))} testID="preset-note-styles" />
      </Row>
    </View>
  );
}
