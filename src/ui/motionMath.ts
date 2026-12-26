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

/** What you are doing in a song. The world comes in with you, steps back when you write, and nears when you sing. */
export type Stage = 'arrive' | 'rest' | 'write' | 'sing' | 'away';
const STAGE: Record<Stage, { veil: number; ms: number }> = {
  arrive: { veil: 0.08, ms: 300 },
  rest: { veil: 0.5, ms: 1800 },
  write: { veil: 0.78, ms: 1200 },
  sing: { veil: 0.2, ms: 1200 },
  // takes, chords and the other tools of a song
  away: { veil: 0.8, ms: 420 },
};

/** The wallpaper behind a page of the quiet screen, or null for any other page. */
export function stageFor(path: string, stage: Stage, still: boolean): { veil: number; ms: number; alive: boolean } | null {
  const song = path.startsWith('/song/');
  if (!song && path !== '/scrapyard' && path !== '/drafts') return null;
  // with reduced motion nothing comes and goes: it is simply at rest
  const s = !song || (still && stage !== 'away') ? 'rest' : stage;
  return { ...STAGE[s], alive: s !== 'write' && s !== 'away' };
}
