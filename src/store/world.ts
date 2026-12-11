/** The world in use. Songs, ideas and setlists are read and created in it. */
import { useSettings } from './settings';

export function useWorldId(): string {
  return useSettings((s) => s.world);
}

export function currentWorldId(): string {
  return useSettings.getState().world;
}
