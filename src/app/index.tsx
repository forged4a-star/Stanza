/** App start: the worlds, or straight into the last world or song when Appearance says so. */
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
      const world = resolveWorld(st.world, (await listWorlds(await getDb())).map((w) => w.id));
      if (world !== st.world) st.set({ world });
      setTo(st.openOn === 'worlds' ? '/worlds' : st.openOn === 'song' ? '/write' : `/world/${world}`);
    })();
  }, []);
  if (to) return <Redirect href={to as never} />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={t.accent} />
    </View>
  );
}
