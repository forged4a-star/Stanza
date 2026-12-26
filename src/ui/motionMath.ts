/** The numbers behind the app's movement. No React in here, so they can be tested on their own. */

/** a press sinks by about this many pixels, whatever the size of the thing */
const SINK = 5;
/** never smaller than this, so a tiny button does not collapse */
const LEAST = 0.92;

export const sunkScale = (width: number) => (width > 0 ? Math.max(LEAST, 1 - SINK / width) : 0.97);

export const STEP = 45;
export const RISE_MS = 280;
/** parts after the eighth arrive with it, so a long page is never kept waiting */
export const riseDelay = (i: number) => Math.min(Math.max(0, i), 7) * STEP;

/** which backdrop strength a page wants: 0 = the wallpaper in full, 1 = only its colours */
export function veilFor(path: string): number {
  if (path === '/' || path === '/worlds' || /^\/world\/[^/]+$/.test(path)) return 0;
  return /^\/(song|draft|story|comic|take|coach|band|video|card)\//.test(path) ? 0.8 : 0.62;
}
