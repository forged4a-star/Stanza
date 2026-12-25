/** Which world to open, from what was remembered. */
export const OPEN_WORLD_ID = 'open-world';

/** The remembered world if it still exists, otherwise Open World. */
export function resolveWorld(saved: string, existing: string[]): string {
  return saved && existing.includes(saved) ? saved : OPEN_WORLD_ID;
}

