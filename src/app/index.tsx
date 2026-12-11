/**
 * App start: the world chooser. With "Open straight into the last world" on, it goes back into
 * the last world's Songs (Home, or the lyric page when "Start on: last song" is chosen).
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { resolveWorld } from '../core/worlds/resolve';
import { getDb } from '../db/client';
import { listWorlds } from '../db/worlds';
import { useSettings } from '../store/settings';
import { useTheme } from '../ui/theme';

export default function Index() {
  const t = useTheme();
  const [to, setTo] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const st = useSettings.getState();
      const ids = (await listWorlds(await getDb())).map((w) => w.id);
      const world = resolveWorld(st.world, ids);
      if (world !== st.world) st.set({ world });
      if (!st.skipChooser) return setTo('/worlds');
      if (st.lastSpace !== 'songs') return setTo(`/world/${world}`);
      setTo(st.startScreen === 'write' ? '/write' : '/home');
    })();
  }, []);
  if (to) return <Redirect href={to as never} />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
      <ActivityIndicator color={t.accent} />
    </View>
  );
}
