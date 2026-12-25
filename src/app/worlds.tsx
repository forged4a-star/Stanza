/** The opening: one full-screen panel per world on its own background, then Learn, then everything else. */
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View, type FlatListInstance } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Plan } from '../core/studio/plan';
import { streak } from '../core/studio/progress';
import { LEARN_SCOPE } from '../core/worlds/background';
import { countsLabel, openedLabel } from '../core/worlds/format';
import { getDb } from '../db/client';
import * as repo from '../db/repo';
import { createWorld, listWorlds, type WorldSummary } from '../db/worlds';
import { Painter } from '../features/worlds/Painter';
import { WorldEditor } from '../features/worlds/WorldEditor';
import { useSettings } from '../store/settings';
import { useStudio } from '../store/studio';
import { Backdrop } from '../ui/Backdrop';
import { alpha } from '../ui/color';
import { Icon, IconButton, type IconName } from '../ui/kit';
import { displayText, font, space, ThemeScope, useTheme } from '../ui/theme';

type Item = { key: string; world?: WorldSummary; last?: { id: string; title: string } | null };

export default function Worlds() {
  const { height } = useWindowDimensions();
  const [items, setItems] = useState<Item[]>([]);
  const [making, setMaking] = useState(false);
  const [painting, setPainting] = useState<{ scope: string; name: string } | null>(null);
  const [at, setAt] = useState(0);
  const list = useRef<FlatListInstance>(null);

  const load = useCallback(async () => {
    const db = await getDb();
    const rows: Item[] = [];
    for (const world of await listWorlds(db)) {
      const id = await repo.lastOpenedSongId(db, world.id);
      const doc = id ? await repo.loadSong(db, id) : null;
      rows.push({ key: world.id, world, last: doc && { id: doc.song.id, title: doc.song.title || 'Untitled' } });
    }
    setItems([...rows, { key: LEARN_SCOPE }, { key: 'more' }]);
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const open = (id: string) => {
    useSettings.getState().set({ world: id });
    router.push(`/world/${id}`);
  };
  const paint = (scope: string, name: string) => setPainting({ scope, name });

  return (
    <View style={{ flex: 1 }} testID="worlds-page">
      <FlatList
        ref={list}
        data={items}
        keyExtractor={(x) => x.key}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
        onScroll={(e) => setAt(Math.round(e.nativeEvent.contentOffset.y / height))}
        scrollEventThrottle={64}
        testID="worlds-scroll"
        renderItem={({ item }) => (
          <ThemeScope.Provider value={item.key === 'more' ? null : item.key}>
            {item.world ? (
              <WorldPanel height={height} world={item.world} last={item.last ?? null} onOpen={() => open(item.key)} onPaint={() => paint(item.key, item.world!.name)} />
            ) : item.key === LEARN_SCOPE ? (
              <LearnPanel height={height} onPaint={() => paint(LEARN_SCOPE, 'Learn')} />
            ) : (
              <MorePanel height={height} onNew={() => setMaking(true)} />
            )}
          </ThemeScope.Provider>
        )}
      />
      <ThemeScope.Provider value={items[at]?.key === 'more' ? null : (items[at]?.key ?? null)}>
        <Dots items={items} at={at} onGo={(i) => list.current?.scrollToIndex({ index: i, animated: true })} />
      </ThemeScope.Provider>
      <WorldEditor
        visible={making}
        world={null}
        onClose={() => setMaking(false)}
        onSave={async (d) => {
          const w = await createWorld(await getDb(), d);
          setMaking(false);
          open(w.id);
        }}
      />
      {painting && <Painter scope={painting.scope} name={painting.name} visible onClose={() => setPainting(null)} />}
    </View>
  );
}

function Panel({ height, children, onPress, label, testID, corner }: { height: number; children: ReactNode; onPress?: () => void; label?: string; testID?: string; corner?: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ height, overflow: 'hidden' }}>
      <Backdrop t={t} testID={testID && `${testID}-bg`} />
      {/* the whole panel opens the world; its own buttons sit on top */}
      {onPress && <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={StyleSheet.absoluteFill} />}
      <View pointerEvents="box-none" testID={testID && `${testID}-text`} style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: space.xl, paddingRight: 48, paddingBottom: insets.bottom + 56, gap: space.sm, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
        {children}
      </View>
      <View style={{ position: 'absolute', top: insets.top + space.sm, right: space.sm, flexDirection: 'row' }}>{corner}</View>
    </View>
  );
}

function Big({ children }: { children: string }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  // long names step down so they stay on the panel
  const size = Math.min(84, Math.max(38, (width * 1.5) / Math.max(5, Math.max(...children.split(' ').map((w) => w.length)) + 1)));
  return (
    <Text style={[{ color: t.text, letterSpacing: -1 }, displayText(t, size), { lineHeight: size * 1.06 }]} numberOfLines={4} accessibilityRole="header" pointerEvents="none">
      {children}
    </Text>
  );
}

function Pill({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID?: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'flex-start', maxWidth: '100%', minHeight: 48, paddingHorizontal: space.lg, borderRadius: 999, backgroundColor: t.accent, marginTop: space.sm }, pressed && { opacity: 0.8 }]}>
      <Icon name={icon} size={18} color={t.accentText} />
      <Text style={{ color: t.accentText, fontWeight: '700', fontSize: font.body, flexShrink: 1 }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function WorldPanel({ height, world, last, onOpen, onPaint }: { height: number; world: WorldSummary; last: { id: string; title: string } | null; onOpen: () => void; onPaint: () => void }) {
  const t = useTheme();
  const sub = { color: t.textDim, fontSize: font.body, pointerEvents: 'none' as const };
  return (
    <Panel height={height} onPress={onOpen} label={`${world.name}. ${countsLabel(world)}`} testID={`world-card-${world.id}`} corner={<IconButton icon="color-fill-outline" label={`Paint ${world.name}`} onPress={onPaint} testID={`paint-${world.id}`} />}>
      <Big>{world.name}</Big>
      <Text style={sub}>{world.kind === 'open' && countsLabel(world) === 'Empty so far' ? 'Loose drafts and ideas that belong to no project.' : countsLabel(world)}</Text>
      {world.kind !== 'open' && <Text style={sub}>{openedLabel(world.openedAt)}</Text>}
      {last && (
        <Pill
          icon="create-outline"
          label={last.title}
          onPress={() => {
            useSettings.getState().set({ world: world.id });
            router.push(`/song/${last.id}`);
          }}
          testID={`continue-${world.id}`}
        />
      )}
    </Panel>
  );
}

function LearnPanel({ height, onPaint }: { height: number; onPaint: () => void }) {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const due = Object.values(s.rev).filter((r) => r.due <= Plan.day()).length;
  const days = streak(s.days);
  return (
    <Panel height={height} onPress={() => router.push('/learn' as never)} label="Learn" testID="learn-card" corner={<IconButton icon="color-fill-outline" label="Paint Learn" onPress={onPaint} testID="paint-learn" />}>
      <Big>Learn</Big>
      <Text style={{ color: t.textDim, fontSize: font.body }}>Music theory, ear training, and songs worth studying.</Text>
      {(days > 0 || due > 0) && <Text style={{ color: t.textDim, fontSize: font.body }}>{[days > 0 && `${days} ${days === 1 ? 'day' : 'days'} in a row`, due > 0 && `${due} to review`].filter(Boolean).join(' · ')}</Text>}
    </Panel>
  );
}

function MorePanel({ height, onNew }: { height: number; onNew: () => void }) {
  const t = useTheme();
  const row = (icon: IconName, title: string, onPress: () => void, testID: string) => (
    <Pressable key={testID} onPress={onPress} accessibilityRole="button" testID={testID} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60 }, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={24} color={t.accent} />
      <Text style={[{ color: t.text, flex: 1 }, displayText(t, 26)]}>{title}</Text>
    </Pressable>
  );
  return (
    <Panel height={height}>
      {row('add', 'New world', onNew, 'new-world')}
      {row('search', 'Search everything', () => router.push('/search' as never), 'worlds-find')}
      {row('bulb-outline', 'Ideas', () => router.push('/inbox'), 'worlds-ideas')}
      {row('musical-notes-outline', 'Play the piano', () => router.push('/play' as never), 'worlds-play')}
      {row('stats-chart-outline', 'Your progress', () => router.push('/progress' as never), 'worlds-progress')}
      {row('color-palette-outline', 'Appearance', () => router.push('/appearance'), 'worlds-appearance')}
      {row('settings-outline', 'Settings', () => router.push('/settings'), 'worlds-settings')}
    </Panel>
  );
}

/** Where you are, and a quick way to any panel. */
function Dots({ items, at, onGo }: { items: Item[]; at: number; onGo: (i: number) => void }) {
  const t = useTheme();
  if (items.length > 24) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'center' }}>
      {items.map((x, i) => (
        <Pressable key={x.key} onPress={() => onGo(i)} accessibilityRole="button" accessibilityLabel={`Go to ${x.world?.name ?? (x.key === LEARN_SCOPE ? 'Learn' : 'more')}`} testID={`dot-${x.key}`} style={{ width: 32, height: 22, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 6, height: i === at ? 18 : 6, borderRadius: 3, backgroundColor: i === at ? t.text : alpha(t.text, 0.4) }} />
        </Pressable>
      ))}
    </View>
  );
}
