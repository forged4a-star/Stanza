/** The opening: one full-screen panel per world on its own background, then Learn, then everything else. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, FlatList, Platform, StyleSheet, Text, useWindowDimensions, View, type FlatListInstance } from 'react-native';
import { NATIVE, Pressable, Rise, still, tick, useValue } from '../ui/motion';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { reviewReady } from '../core/studio/review';
import { streak } from '../core/studio/progress';
import { LEARN_SCOPE } from '../core/worlds/background';
import { countsLabel, openedLabel } from '../core/worlds/format';
import { getDb } from '../db/client';
import * as repo from '../db/repo';
import { createWorld, listWorlds, type WorldSummary } from '../db/worlds';
import { Big } from '../features/worlds/Big';
import { Painter } from '../features/worlds/Painter';
import { WorldEditor } from '../features/worlds/WorldEditor';
import { useSettings } from '../store/settings';
import { useStudio } from '../store/studio';
import { Backdrop } from '../ui/Backdrop';
import { Icon, IconButton, type IconName } from '../ui/kit';
import { displayText, font, space, ThemeScope, useTheme } from '../ui/theme';

/** a list whose scrolling can drive movement directly */
const Panels = Animated.createAnimatedComponent(FlatList<Item>);

type Item = { key: string; world?: WorldSummary; last?: { id: string; title: string } | null };

export default function Worlds() {
  const { height } = useWindowDimensions();
  const [items, setItems] = useState<Item[]>([]);
  const [making, setMaking] = useState(false);
  const [painting, setPainting] = useState<{ scope: string; name: string } | null>(null);
  const [at, setAt] = useState(0);
  const list = useRef<FlatListInstance>(null);
  const scroll = useValue(0);
  const drift = useDrift();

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
      <Panels
        ref={list}
        data={items}
        keyExtractor={(x) => x.key}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], { useNativeDriver: NATIVE, listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => setAt(Math.round(e.nativeEvent.contentOffset.y / height)) })}
        scrollEventThrottle={16}
        // a wallpaper is a full-screen picture: keep only the neighbours ready
        windowSize={5}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        testID="worlds-scroll"
        renderItem={({ item, index }) => (
          <ThemeScope.Provider value={item.key === 'more' ? null : item.key}>
            {item.world ? (
              <WorldPanel place={{ index, scroll, drift, first: index === 0 }} height={height} world={item.world} last={item.last ?? null} onOpen={() => open(item.key)} onPaint={() => paint(item.key, item.world!.name)} />
            ) : item.key === LEARN_SCOPE ? (
              <LearnPanel place={{ index, scroll, drift }} height={height} onPaint={() => paint(LEARN_SCOPE, 'Learn')} />
            ) : (
              <MorePanel place={{ index, scroll, drift }} height={height} onNew={() => setMaking(true)} />
            )}
          </ThemeScope.Provider>
        )}
      />
      <ThemeScope.Provider value={items[at]?.key === 'more' ? null : (items[at]?.key ?? null)}>
        <Dots items={items} at={at} scroll={scroll} height={height} onGo={(i) => (tick(), list.current?.scrollToIndex({ index: i, animated: !still() }))} />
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

/** Where a panel stands in the scroll, and the slow drift all wallpapers share. */
interface Place {
  index: number;
  scroll: Animated.Value;
  drift: Animated.Value;
  first?: boolean;
}

/** A very slow sway, only while this screen is the one in front. */
function useDrift() {
  const v = useValue(0);
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused || still()) return;
    const go = (toValue: number) => Animated.timing(v, { toValue, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE, isInteraction: false }); // lists wait for interactions to end, and this one never does
    const loop = Animated.loop(Animated.sequence([go(1), go(0)]));
    loop.start();
    return () => loop.stop();
  }, [v, focused]);
  return v;
}

function Panel({ height, place, children, onPress, label, testID, corner }: { height: number; place: Place; children: ReactNode; onPress?: () => void; label?: string; testID?: string; corner?: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  /** -1 while the panel is one screen below, 0 in place, 1 one screen above */
  const rel = place.scroll.interpolate({ inputRange: [(place.index - 1) * height, (place.index + 1) * height], outputRange: [-1, 1], extrapolate: 'clamp' });
  const move = (range: number[]) => rel.interpolate({ inputRange: [-1, 0, 1], outputRange: range });
  const sway = (by: number) => place.drift.interpolate({ inputRange: [0, 1], outputRange: [-by, by] });
  // the picture lags behind the page and the words run ahead of it
  const calm = still();
  const depth = calm ? undefined : { far: [{ translateY: move([-height * 0.42, 0, height * 0.42]) }, { translateX: sway(7) }], near: [{ translateY: move([-height * 0.26, 0, height * 0.26]) }, { translateX: sway(-13) }] };
  return (
    <View style={{ height, overflow: 'hidden' }}>
      <Backdrop t={t} testID={testID && `${testID}-bg`} depth={depth} />
      {/* the whole panel opens the world; its own buttons sit on top */}
      {onPress && <Pressable fixed onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={StyleSheet.absoluteFill} />}
      <Animated.View pointerEvents="box-none" testID={testID && `${testID}-text`} style={[{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: space.xl, paddingRight: 48, paddingBottom: insets.bottom + 56, gap: space.sm, maxWidth: 900, width: '100%', alignSelf: 'center' }, !calm && { opacity: rel.interpolate({ inputRange: [-0.7, 0, 0.7], outputRange: [0, 1, 0], extrapolate: 'clamp' }), transform: [{ translateY: move([height * 0.16, 0, -height * 0.1]) }] }]}>
        {children}
      </Animated.View>
      <View style={{ position: 'absolute', top: insets.top + space.sm, right: space.sm, flexDirection: 'row' }}>{corner}</View>
    </View>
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

function WorldPanel({ height, place, world, last, onOpen, onPaint }: { height: number; place: Place; world: WorldSummary; last: { id: string; title: string } | null; onOpen: () => void; onPaint: () => void }) {
  const t = useTheme();
  const sub = { color: t.textDim, fontSize: font.body, pointerEvents: 'none' as const };
  return (
    <Panel height={height} place={place} onPress={onOpen} label={`${world.name}. ${countsLabel(world)}`} testID={`world-card-${world.id}`} corner={<IconButton icon="color-fill-outline" label={`Paint ${world.name}`} onPress={onPaint} testID={`paint-${world.id}`} />}>
      <Rise from={place.first ? 34 : 0}>
        <Big>{world.name}</Big>
      </Rise>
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

function LearnPanel({ height, place, onPaint }: { height: number; place: Place; onPaint: () => void }) {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const waiting = reviewReady(s);
  const days = streak(s.days);
  return (
    <Panel height={height} place={place} onPress={() => router.push('/learn' as never)} label="Learn" testID="learn-card" corner={<IconButton icon="color-fill-outline" label="Paint Learn" onPress={onPaint} testID="paint-learn" />}>
      <Big>Learn</Big>
      <Text style={{ color: t.textDim, fontSize: font.body }}>Music theory, ear training, and songs worth studying.</Text>
      {(days > 0 || waiting) && <Text style={{ color: t.textDim, fontSize: font.body }}>{[days > 0 && `${days} ${days === 1 ? 'day' : 'days'} in a row`, waiting && 'Today’s review is ready'].filter(Boolean).join(' · ')}</Text>}
    </Panel>
  );
}

function MorePanel({ height, place, onNew }: { height: number; place: Place; onNew: () => void }) {
  const t = useTheme();
  const row = (icon: IconName, title: string, onPress: () => void, testID: string) => (
    <Pressable key={testID} onPress={onPress} accessibilityRole="button" testID={testID} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60 }, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={24} color={t.accent} />
      <Text style={[{ color: t.text, flex: 1 }, displayText(t, 28)]}>{title}</Text>
    </Pressable>
  );
  const rows = [
    ...(Platform.OS === 'web' ? [row('desktop-outline', 'Studio', () => router.push('/studio' as never), 'worlds-studio')] : []),
    row('add', 'New world', onNew, 'new-world'),
    row('search', 'Search everything', () => router.push('/search' as never), 'worlds-find'),
    row('bulb-outline', 'Ideas', () => router.push('/inbox'), 'worlds-ideas'),
    row('musical-notes-outline', 'Play the piano', () => router.push('/play' as never), 'worlds-play'),
    row('stats-chart-outline', 'Your progress', () => router.push('/progress' as never), 'worlds-progress'),
    row('color-palette-outline', 'Appearance', () => router.push('/appearance'), 'worlds-appearance'),
    row('settings-outline', 'Settings', () => router.push('/settings'), 'worlds-settings'),
  ];
  return (
    <Panel height={height} place={place}>
      {/* they gather as the panel comes up, the lower ones from further away, and follow your finger */}
      {rows.map((r, i) => (
        <Animated.View key={i} style={!still() && { transform: [{ translateY: place.scroll.interpolate({ inputRange: [(place.index - 1) * height, place.index * height], outputRange: [i * 26, 0], extrapolate: 'clamp' }) }] }}>
          {r}
        </Animated.View>
      ))}
    </Panel>
  );
}

/** Where you are, and a quick way to any panel. */
function Dots({ items, at, scroll, height, onGo }: { items: Item[]; at: number; scroll: Animated.Value; height: number; onGo: (i: number) => void }) {
  const t = useTheme();
  if (items.length > 24) return null;
  /** the mark grows as its panel comes closer, with your finger rather than after it */
  const near = (i: number, away: number, here: number) => scroll.interpolate({ inputRange: [(i - 1) * height, i * height, (i + 1) * height], outputRange: [away, here, away], extrapolate: 'clamp' });
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'center' }}>
      {items.map((x, i) => (
        <Pressable key={x.key} onPress={() => onGo(i)} accessibilityRole="button" accessibilityState={{ selected: i === at }} accessibilityLabel={`Go to ${x.world?.name ?? (x.key === LEARN_SCOPE ? 'Learn' : 'more')}`} testID={`dot-${x.key}`} style={{ width: 32, height: 22, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.text, opacity: 0.4 }} />
          <Animated.View style={{ position: 'absolute', width: 6, height: 20, borderRadius: 3, backgroundColor: t.text, opacity: near(i, 0, 1), transform: [{ scaleY: near(i, 0.3, 1) }] }} />
        </Pressable>
      ))}
    </View>
  );
}
