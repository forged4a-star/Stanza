/**
 * A world's background: ready-made, your own colours, or a photo, with an
 * optional drawn scene over it. The whole app takes its colours from this
 * (see ui/themeEngine.ts).
 */
export type SceneId = 'none' | 'hills' | 'waves' | 'stars' | 'sun' | 'rain' | 'vinyl' | 'strings';
export const SCENES: { id: SceneId; name: string }[] = [
  { id: 'none', name: 'Plain' },
  { id: 'hills', name: 'Hills' },
  { id: 'waves', name: 'Waves' },
  { id: 'stars', name: 'Stars' },
  { id: 'sun', name: 'Sun' },
  { id: 'rain', name: 'Rain' },
  { id: 'vinyl', name: 'Record' },
  { id: 'strings', name: 'Strings' },
];

export type Background =
  | { kind: 'preset'; id: string; scene?: SceneId }
  | { kind: 'color'; color: string; color2?: string; scene?: SceneId }
  /** dim: 0 = as clear as text allows, 1 = nearly hidden */
  | { kind: 'photo'; photo: string; dim: number; color?: string };

export interface BackgroundPreset {
  id: string;
  name: string;
  /** top and bottom colour when dark, and when light */
  dark: [string, string];
  light: [string, string];
  /** accent on the dark version, and on the light one */
  accent: string;
  accentLight: string;
  scene: SceneId;
}

export const BACKGROUNDS: BackgroundPreset[] = [
  { id: 'night', name: 'Night drive', dark: ['#0b1026', '#1d1640'], light: ['#dfe4fb', '#cfc9f2'], accent: '#ffb454', accentLight: '#5b3fd6', scene: 'stars' },
  { id: 'ember', name: 'Ember', dark: ['#2a0d12', '#5a1a16'], light: ['#ffe3d3', '#ffc4a8'], accent: '#ff8a5c', accentLight: '#b3321a', scene: 'sun' },
  { id: 'tide', name: 'Low tide', dark: ['#06232e', '#0b4550'], light: ['#d8f1f0', '#a9dfe0'], accent: '#5fe0cf', accentLight: '#08696b', scene: 'waves' },
  { id: 'moss', name: 'Moss', dark: ['#10201a', '#1f3f2c'], light: ['#e4efd9', '#c2dcb4'], accent: '#c8e36b', accentLight: '#3c6412', scene: 'hills' },
  { id: 'plum', name: 'Plum', dark: ['#230f2e', '#46194f'], light: ['#f4e0f7', '#e2bfe9'], accent: '#ff8fd0', accentLight: '#9c1f86', scene: 'vinyl' },
  { id: 'rain', name: 'Wet street', dark: ['#131a21', '#26333f'], light: ['#e3e9ee', '#c5d0da'], accent: '#7cc6ff', accentLight: '#1c5f96', scene: 'rain' },
  { id: 'paper', name: 'Paper', dark: ['#1b1814', '#2c261e'], light: ['#faf4e6', '#efe3c9'], accent: '#e2a94b', accentLight: '#8f4f0a', scene: 'strings' },
  { id: 'rose', name: 'Rosewater', dark: ['#2c1220', '#54203a'], light: ['#ffe6ec', '#ffc9d6'], accent: '#ff9fb2', accentLight: '#b3224f', scene: 'waves' },
  { id: 'citrus', name: 'Citrus', dark: ['#251d05', '#4a3a08'], light: ['#fff6cc', '#ffe48a'], accent: '#ffd43b', accentLight: '#7a5200', scene: 'sun' },
  { id: 'aurora', name: 'Aurora', dark: ['#071a24', '#1a2f4f'], light: ['#dff6ee', '#c4e3f7'], accent: '#6bf0b0', accentLight: '#0b6a4d', scene: 'strings' },
  { id: 'dusk', name: 'Dusk', dark: ['#1a1433', '#5a2a4a'], light: ['#ece3ff', '#ffd3c9'], accent: '#ffa38f', accentLight: '#a12f52', scene: 'hills' },
  { id: 'clay', name: 'Clay', dark: ['#26150f', '#4b2a1c'], light: ['#f7e5d8', '#e7c4ab'], accent: '#f2a36b', accentLight: '#96401a', scene: 'hills' },
  { id: 'cobalt', name: 'Cobalt', dark: ['#0a1a4a', '#1136a0'], light: ['#dce6ff', '#b0c6ff'], accent: '#ffe066', accentLight: '#1c3fc4', scene: 'vinyl' },
  { id: 'ink', name: 'Ink', dark: ['#0c0c0e', '#17171b'], light: ['#ffffff', '#f0f0f2'], accent: '#e8e8ec', accentLight: '#16151a', scene: 'none' },
  { id: 'jade', name: 'Jade', dark: ['#04221f', '#0a4a3c'], light: ['#d9f3e6', '#aee3cb'], accent: '#ffcf70', accentLight: '#0a6350', scene: 'waves' },
  { id: 'violet', name: 'Ultraviolet', dark: ['#160a3a', '#3b13a0'], light: ['#e9e0ff', '#cdbcff'], accent: '#7df9ff', accentLight: '#5a24d6', scene: 'stars' },
];

export const presetOf = (id: string) => BACKGROUNDS.find((b) => b.id === id) ?? BACKGROUNDS[0];
export const LEARN_SCOPE = 'learn';

const HEX = /^#[0-9a-f]{6}$/i;

/** What a world looks like before anyone paints it: always the same for the same world. */
export function defaultBackground(worldId: string): Background {
  if (worldId === 'open-world') return { kind: 'preset', id: 'night' };
  if (worldId === LEARN_SCOPE) return { kind: 'preset', id: 'paper' };
  let h = 7;
  for (const c of worldId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  // the first two belong to Open World and Learn; new worlds take the others
  const rest = BACKGROUNDS.filter((b) => b.id !== 'night' && b.id !== 'paper');
  return { kind: 'preset', id: rest[h % rest.length].id };
}

/** Saved text → a background. Anything unreadable gives the world its default. */
export function parseBackground(raw: unknown, worldId: string): Background {
  let o: Record<string, unknown> | null = null;
  try {
    o = typeof raw === 'string' ? JSON.parse(raw) : (raw as Record<string, unknown>);
  } catch {
    o = null;
  }
  if (!o || typeof o !== 'object') return defaultBackground(worldId);
  const scene = SCENES.some((s) => s.id === o.scene) ? { scene: o.scene as SceneId } : {};
  if (o.kind === 'preset' && BACKGROUNDS.some((b) => b.id === o.id)) return { kind: 'preset', id: o.id as string, ...scene };
  if (o.kind === 'color' && typeof o.color === 'string' && HEX.test(o.color)) return { kind: 'color', color: o.color, ...(typeof o.color2 === 'string' && HEX.test(o.color2) && { color2: o.color2 }), ...scene };
  if (o.kind === 'photo' && typeof o.photo === 'string' && /^[\w.-]+$/.test(o.photo))
    return { kind: 'photo', photo: o.photo, dim: typeof o.dim === 'number' && Number.isFinite(o.dim) ? Math.min(1, Math.max(0, o.dim)) : 0.3, ...(typeof o.color === 'string' && HEX.test(o.color) && { color: o.color }) };
  return defaultBackground(worldId);
}
