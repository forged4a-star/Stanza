/** /write: the lyric page of the song you were last working on (or a fresh one). Home's Continue, the start setting and the tests use it. */
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import { getDb } from '../db/client';
import * as repo from '../db/repo';
import { useTheme } from '../ui/theme';
import { currentWorldId } from '../store/world';

export default function Write() {
  const t = useTheme();
  useEffect(() => {
    (async () => {
      const db = await getDb();
      let id = await repo.lastOpenedSongId(db, currentWorldId());
      if (!id) id = (await repo.createSong(db, { world: currentWorldId() })).song.id;
      router.replace(`/song/${id}`);
    })();
  }, []);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
      <ActivityIndicator color={t.accent} />
    </View>
  );
}
