/**
 * The list layouts for worlds: Editorial (a numbered contents page in serif
 * type) and Console (boxed rows in typewriter type with progress bars). Both
 * keep every control and test id of the card and tile layouts.
 */
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { countsLabel, openedLabel } from '../../core/worlds/format';
import type { Space } from '../../core/worlds/resolve';
import type { WorldSummary } from '../../db/worlds';
import { Icon } from '../../ui/kit';
import { displayText, font, space, useTheme, type Theme } from '../../ui/theme';

type Variant = 'editorial' | 'console';

const two = (n: number) => String(n).padStart(2, '0');
const label = (t: Theme) => ({ color: t.textDim, fontSize: font.tiny + 1, letterSpacing: 1.2, textTransform: 'uppercase' as const, ...(t.preset.labelFont ? { fontFamily: t.preset.labelFont } : { fontWeight: '700' as const }) });
const items = (w: WorldSummary) => w.songs + w.ideas + w.setlists + w.characters + w.places;

/** A bar of 12 cells filled in proportion, like a level meter. */
function Meter({ t, value, max, color }: { t: Theme; value: number; max: number; color: string }) {
  const on = max > 0 ? Math.max(value > 0 ? 1 : 0, Math.round((value / max) * 12)) : 0;
  return (
    <View style={{ flexDirection: 'row', gap: 2 }} accessible={false}>
      {Array.from({ length: 12 }, (_, i) => (
        <View key={i} style={{ width: 8, height: 6, backgroundColor: i < on ? color : t.surface2 }} />
      ))}
    </View>
  );
}

/** The world chooser as a list. */
export function WorldsList({ variant, worlds, current, onOpen }: { variant: Variant; worlds: WorldSummary[]; current: string; onOpen: (id: string) => void }) {
  const t = useTheme();
  const max = Math.max(1, ...worlds.map(items));
  const lb = label(t);
  return (
    <View style={variant === 'console' ? { gap: space.sm } : { borderTopWidth: t.preset.line, borderTopColor: t.border }}>
      {worlds.map((w, i) => {
        const color = w.kind === 'open' ? t.textDim : w.color || t.accent;
        return (
          <Pressable
            key={w.id}
            onPress={() => onOpen(w.id)}
            accessibilityRole="button"
            accessibilityLabel={`${w.name}. ${countsLabel(w)}`}
            testID={`world-card-${w.id}`}
            style={({ pressed }) => [
              variant === 'console'
                ? { borderWidth: t.preset.line, borderColor: w.id === current ? t.preset.ink : t.border, padding: space.md, gap: 6, backgroundColor: t.surface }
                : { flexDirection: 'row', gap: space.md, paddingVertical: space.lg, borderBottomWidth: t.preset.line, borderBottomColor: t.border },
              pressed && { opacity: 0.8 },
            ]}
          >
            {variant === 'editorial' ? (
              <>
                <Text style={[displayText(t, 26), { color: t.textFaint, width: 44 }]}>{two(i + 1)}</Text>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[displayText(t, 26), { color: t.text }]} numberOfLines={2}>
                    {w.name}
                  </Text>
                  {!!w.notes && w.kind !== 'open' && (
                    <Text style={{ color: t.textDim, fontSize: font.body, fontStyle: 'italic' }} numberOfLines={2}>
                      {w.notes}
                    </Text>
                  )}
                  <Text style={lb}>
                    {countsLabel(w)}
                    {w.kind === 'open' ? '' : ` · ${openedLabel(w.openedAt)}`}
                  </Text>
                </View>
                <View style={{ width: 3, alignSelf: 'stretch', backgroundColor: color }} />
              </>
            ) : (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <Text style={[lb, { color: w.id === current ? t.preset.ink : t.textFaint }]}>{w.id === current ? '▶' : '·'}</Text>
                  <Text style={[displayText(t, 17), { flex: 1, color: t.text }]} numberOfLines={1}>
                    {w.name}
                  </Text>
                  <Text style={lb}>{w.kind === 'open' ? 'OPEN' : openedLabel(w.openedAt)}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <Meter t={t} value={items(w)} max={max} color={color} />
                  <Text style={[lb, { flex: 1 }]} numberOfLines={1}>
                    {countsLabel(w)}
                  </Text>
                </View>
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

interface Entry {
  id: Space;
  title: string;
  blurb: string;
  ready: boolean;
}

const ENTRIES: Entry[] = [
  { id: 'songs', title: 'Songs', blurb: 'Lyrics, chords, melody, takes and setlists.', ready: true },
  { id: 'story', title: 'Story', blurb: 'Folders, chapters and scenes, outlines and a plot map.', ready: true },
  { id: 'comics', title: 'Comics / Manga', blurb: 'Pages and numbered panels: what is drawn, dialogue, captions, and your own art.', ready: true },
];

/** A world's home as a numbered contents page (Editorial) or a desk of boxes (Console). */
export function WorldHomeList({ variant, world, onLaunch }: { variant: Variant; world: WorldSummary; onLaunch: (s: Space) => void }) {
  const t = useTheme();
  const lb = label(t);
  const color = world.kind === 'open' ? t.textDim : world.color || t.accent;
  const total = Math.max(1, world.songs + world.ideas);
  const row = (key: string, n: number, title: string, sub: string, onPress: () => void, testID: string, a11y: string, extra?: { ready?: boolean; meter?: number; accent?: string }) => {
    const ready = extra?.ready !== false;
    return (
      <Pressable
        key={key}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ disabled: !ready }}
        accessibilityLabel={a11y}
        testID={testID}
        style={({ pressed }) => [
          variant === 'console' ? { borderWidth: t.preset.line, borderColor: t.border, padding: space.md, gap: 6, backgroundColor: t.surface } : { flexDirection: 'row', gap: space.md, paddingVertical: space.lg, borderBottomWidth: t.preset.line, borderBottomColor: t.border },
          !ready && { opacity: 0.6 },
          pressed && ready && { opacity: 0.8 },
        ]}
      >
        {variant === 'editorial' ? (
          <>
            <Text style={[displayText(t, 22), { color: t.textFaint, width: 40 }]}>{two(n)}</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[displayText(t, 24), { color: t.text }]}>{title}</Text>
              <Text style={{ color: t.textDim, fontSize: font.body }}>{sub}</Text>
              {!ready && <Text style={[lb, { color: extra?.accent ?? t.preset.ink, marginTop: 2 }]}>Coming in the next update</Text>}
            </View>
            {ready && <Icon name="arrow-forward" size={20} color={t.textDim} />}
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Text style={[lb, { color: extra?.accent ?? t.preset.ink }]}>{`[${two(n)}]`}</Text>
              <Text style={[displayText(t, 16), { flex: 1, color: t.text }]}>{title}</Text>
              <Text style={lb}>{ready ? 'OPEN ›' : 'NEXT UPDATE'}</Text>
            </View>
            <Text style={{ color: t.textDim, fontSize: font.small }}>{sub}</Text>
            {extra?.meter !== undefined && <Meter t={t} value={extra.meter} max={total} color={extra.accent ?? t.preset.ink} />}
          </>
        )}
      </Pressable>
    );
  };
  return (
    <View style={{ gap: variant === 'console' ? space.sm : 0 }}>
      <View style={{ gap: 4, marginBottom: space.md }}>
        <Text style={[lb, { color: t.preset.ink }]}>{world.kind === 'open' ? 'Open World' : 'World'}</Text>
        <Text style={[{ color: t.text }, displayText(t, variant === 'editorial' ? 40 : 28)]} accessibilityRole="header" numberOfLines={2} testID="launcher-name">
          {world.name}
        </Text>
        <View style={{ height: 3, width: 56, backgroundColor: color }} />
        <Text style={lb}>{countsLabel(world)}</Text>
      </View>
      {variant === 'editorial' && <View style={{ borderTopWidth: t.preset.line, borderTopColor: t.border }} />}
      {ENTRIES.map((e, i) =>
        row(e.id, i + 1, e.title, e.id === 'songs' ? `${world.songs} song${world.songs === 1 ? '' : 's'} · ${world.ideas} idea${world.ideas === 1 ? '' : 's'}` : e.id === 'comics' ? `${world.comics} comic${world.comics === 1 ? '' : 's'} · ${e.blurb}` : e.id === 'story' ? `${world.stories} stor${world.stories === 1 ? 'y' : 'ies'} · ${e.blurb}` : e.blurb, () => onLaunch(e.id), `space-${e.id}`, `${e.title}${e.ready ? '' : ', coming in the next update'}`, {
          ready: e.ready,
          meter: e.id === 'songs' ? world.songs : undefined,
          accent: t.preset.spaces[e.id],
        })
      )}
      {row('cast', 4, 'Characters & places', `${world.characters} character${world.characters === 1 ? '' : 's'} · ${world.places} place${world.places === 1 ? '' : 's'}`, () => router.push(`/world/${world.id}/cast`), 'world-cast', 'Characters & places')}
      {row(
        'organise',
        5,
        world.kind === 'open' ? 'Organise Open World' : 'Organise',
        world.kind === 'open' ? 'Inbox, collections, tags, stale drafts, promote to a world' : 'Collections, tags, stale drafts',
        () => router.push(`/world/${world.id}/organise`),
        'world-organise',
        world.kind === 'open' ? 'Organise Open World' : 'Organise'
      )}
      {!!world.notes && world.kind !== 'open' && (
        <View style={{ paddingVertical: space.lg, gap: 4 }}>
          <Text style={lb}>Notes</Text>
          <Text style={{ color: t.text, fontSize: font.body, fontStyle: variant === 'editorial' ? 'italic' : 'normal' }}>{world.notes}</Text>
        </View>
      )}
    </View>
  );
}
