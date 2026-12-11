/** Which world and workspace to open, from what was remembered. */
export type Space = 'songs' | 'story' | 'comics';
export const OPEN_WORLD_ID = 'open-world';

/** The remembered world if it still exists, otherwise Open World. */
export function resolveWorld(saved: string, existing: string[]): string {
  return saved && existing.includes(saved) ? saved : OPEN_WORLD_ID;
}

export function normalizeSpace(v: unknown): Space {
  return v === 'story' || v === 'comics' ? v : 'songs';
}
