/**
 * The bar along the bottom of the top-level screens: Home, Songs, Capture,
 * Inbox and Sets. Inside a song its own tab bar takes over.
 */
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { startCapture } from '../features/capture/capture';
import { useSettings } from '../store/settings';
import { Icon, type IconName } from './kit';
import { alpha } from './color';
import { font, useTheme } from './theme';
import { useSlot } from './modules';

export type NavTab = 'home' | 'songs' | 'inbox' | 'sets';

const ITEMS: { id: NavTab | 'capture'; label: string; icon: IconName; on: IconName; href?: string }[] = [
  { id: 'home', label: 'Home', icon: 'home-outline', on: 'home', href: '/home' },
  { id: 'songs', label: 'Songs', icon: 'library-outline', on: 'library', href: '/library' },
  { id: 'capture', label: 'Capture', icon: 'mic-outline', on: 'mic' },
  { id: 'inbox', label: 'Inbox', icon: 'file-tray-outline', on: 'file-tray', href: '/inbox' },
  { id: 'sets', label: 'Sets', icon: 'list-outline', on: 'list', href: '/setlists' },
];

const rank = (l: string[], id: string) => (l.includes(id) ? l.indexOf(id) : l.length);

export function AppNav({ active }: { active: NavTab }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const labels = useSettings((s) => s.navLabels);
  // the chosen items in the chosen order; the screen you're on always shows
  const { shown } = useSlot('app.nav');
  const onColor = t.preset.legacy ? t.accent : t.preset.ink;
  const items = ITEMS.filter((it) => shown.includes(it.id) || it.id === active).sort((a, b) => rank(shown, a.id) - rank(shown, b.id));
  const floating = !t.preset.legacy && t.preset.layout.bar === 'floating';
  const bar = (
    <View style={floating ? { flexDirection: 'row', borderWidth: t.preset.line, borderColor: t.border, backgroundColor: t.surface, borderRadius: t.r.xl, paddingVertical: 4, ...({ boxShadow: t.shadow.card } as object) } : { flexDirection: 'row', borderTopWidth: t.preset.line, borderTopColor: t.preset.legacy ? alpha(t.border, 0.8) : t.border, backgroundColor: t.preset.legacy ? t.surface : t.bg, paddingBottom: Math.max(insets.bottom, 4), paddingTop: 4 }} accessibilityRole="tablist">
      {items.map((it) => {
        const on = it.id === active;
        const capture = it.id === 'capture';
        return (
          <Pressable
            key={it.id}
            onPress={() => {
              if (capture) startCapture({ songId: null, label: 'Idea' });
              else if (!on) router.dismissTo(it.href as '/');
            }}
            accessibilityRole={capture ? 'button' : 'tab'}
            accessibilityState={{ selected: on }}
            aria-selected={on}
            accessibilityLabel={capture ? 'Record an idea' : it.label}
            testID={`nav-${it.id}`}
            style={[{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48, gap: 2 }, !t.preset.legacy && !floating && !capture && { borderTopWidth: 2, borderTopColor: on ? t.accent : 'transparent', marginTop: -4 - t.preset.line }]}
          >
            {capture ? (
              <View style={{ width: 44, height: 44, borderRadius: t.preset.legacy ? 22 : t.r.md, backgroundColor: t.preset.legacy ? t.record : t.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="mic" size={22} color={t.preset.legacy ? '#fff' : t.accentText} />
              </View>
            ) : (
              <>
                <Icon name={on ? it.on : it.icon} size={22} color={on ? onColor : t.textDim} />
                {labels && <Text style={{ fontSize: font.small - 2, color: on ? onColor : t.textDim, fontWeight: on ? '700' : '500', ...(!t.preset.legacy && t.preset.labelFont ? { fontFamily: t.preset.labelFont, fontWeight: 'normal', letterSpacing: 0.4 } : null) }}>{it.label}</Text>}
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
  if (!floating) return bar;
  return <View style={{ paddingHorizontal: 12, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 10) }}>{bar}</View>;
}
