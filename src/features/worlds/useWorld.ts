/** A world's details, reloaded whenever the screen comes into view. */
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getDb } from '../../db/client';
import { getWorld, type World } from '../../db/worlds';

export function useWorld(id: string | undefined): { world: World | null; loaded: boolean; reload: () => void } {
  const [state, setState] = useState<{ world: World | null; loaded: boolean }>({ world: null, loaded: false });
  const load = useCallback(async () => {
    if (!id) return;
    const w = await getWorld(await getDb(), id);
    setState({ world: w, loaded: true });
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  return { ...state, reload: () => void load() };
}
