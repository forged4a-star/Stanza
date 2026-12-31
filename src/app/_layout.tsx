import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { DefaultTheme, router, Stack, ThemeProvider, usePathname } from 'expo-router';
import * as QuickActions from 'expo-quick-actions';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { setAudioLatency, setVolume } from '../audio/engine';
import { loadInstruments } from '../audio/instruments';
import { startEditLog } from '../store/editLog';
import { startAutoSync } from '../sync/runner';
import { getDb } from '../db/client';
import { CaptureHost } from '../features/capture/capture';
import { useSettings } from '../store/settings';
import { DialogHost } from '../ui/Dialogs';
import { useAppFonts } from '../ui/fonts';
import { NightScope, ThemeScope, useTheme } from '../ui/theme';
import { PianoDock } from '../features/piano/PianoDock';
import { LiveBackdrop } from '../ui/Backdrop';
import { still } from '../ui/motion';
import { stageFor, veilFor } from '../ui/motionMath';
import { useStage } from '../store/stage';
import { LEARN_SCOPE } from '../core/worlds/background';
import { useBackgrounds } from '../store/backgrounds';
import { useMix } from '../store/mix';
import { useStudio } from '../store/studio';

/** App-icon long-press → "Record idea" (iOS and Android). */
function setupQuickActions() {
  if (Platform.OS === 'web') return;
  const go = (a: QuickActions.Action | undefined) => {
    const href = a?.params?.href;
    if (typeof href === 'string') setTimeout(() => router.push(href as '/record'), 300);
  };
  void QuickActions.setItems([{ id: 'record', title: 'Record idea', icon: Platform.OS === 'ios' ? 'symbol:mic.fill' : null, params: { href: '/record' } }]).catch(() => {});
  go(QuickActions.initial);
  QuickActions.addListener(go);
}

/** the navigator paints nothing itself, so the backdrop shows through every screen */
const CLEAR = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: 'transparent', card: 'transparent' } };

/** Whose background a page draws on: the world in its address, Learn, or the world in use. */
export function scopeOf(path: string): string | null {
  if (/^\/(learn|study)(\/|$)/.test(path)) return LEARN_SCOPE;
  return /^\/world\/([^/]+)/.exec(path)?.[1] ?? null;
}

export default function RootLayout() {
  const path = usePathname();
  const quiet = useSettings((s) => s.writingPage === 'new');
  return (
    <ThemeScope.Provider value={scopeOf(path)}>
      <NightScope.Provider value={quiet && (path.startsWith('/song/') || path === '/scrapyard' || path === '/drafts')}>
        <Root />
      </NightScope.Provider>
    </ThemeScope.Provider>
  );
}

function Root() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = useTheme();
  const path = usePathname();
  const quiet = useSettings((s) => s.writingPage === 'new');
  const stage = useStage((s) => s.stage);
  const near = quiet ? stageFor(path, stage, still()) : null;
  // the bundled typefaces load in a moment; showing the app before then would flash the wrong font
  const fontsReady = useAppFonts();

  useEffect(() => {
    (async () => {
      try {
        await getDb();
        await useSettings.getState().load();
        await Promise.all([useBackgrounds.getState().load(), useStudio.getState().load(), useMix.getState().load()]);
        setReady(true);
        setupQuickActions();
        // the recorded guitars and bass, once the first screen has settled
        setTimeout(() => void loadInstruments(), 1500);
        // chord player volume: apply the saved level now and follow later changes
        setAudioLatency(useSettings.getState().audioMode === 'fast' ? 'interactive' : 'playback');
        setVolume(useSettings.getState().volume);
        useSettings.subscribe((st, prev) => {
          if (st.volume !== prev.volume) setVolume(st.volume);
          if (st.audioMode !== prev.audioMode) setAudioLatency(st.audioMode === 'fast' ? 'interactive' : 'playback');
        });
        startEditLog();
        void startAutoSync();
      } catch (e) {
        // a part somebody sent needs none of the songs kept here
        if (Platform.OS === 'web' && /\/parts\/?$/.test(window.location.pathname)) return setReady(true);
        console.error(e);
        setError(String(e));
      }
    })();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') document.body.style.backgroundColor = t.bg;
  }, [t.bg]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // with a mouse, things you can press brighten a little before you do
    const css = document.createElement('style');
    css.textContent = '@media (hover: hover) { [role=button], [role=tab], [role=switch] { transition: filter 140ms ease-out } [role=button]:hover, [role=tab]:hover, [role=switch]:hover { filter: brightness(1.1) } }';
    document.head.appendChild(css);
    return () => css.remove();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: t.bg }}>
      <SafeAreaProvider>
        <StatusBar style={t.dark ? 'light' : 'dark'} />
        <LiveBackdrop t={t} veil={near?.veil ?? veilFor(path)} ms={near?.ms} alive={near?.alive} testID="backdrop" />
        {ready && fontsReady ? (
          <ThemeProvider value={CLEAR}>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade' }} />
            <PianoDock />
          </ThemeProvider>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            {error ? <Text style={{ color: t.danger, textAlign: 'center' }}>Could not open your songs: {error}</Text> : <ActivityIndicator color={t.accent} />}
          </View>
        )}
        {ready && fontsReady && <CaptureHost />}
        <DialogHost />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
