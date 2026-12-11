/**
 * Colour palettes for lyric cards, grouped by mood. Each has a background
 * pair (for gradients), text, a quieter colour for credits, an accent and a
 * highlight (for marker emphasis). Text is always readable on the background.
 */
export type Mood = 'light' | 'dark' | 'neon' | 'pastel' | 'earthy' | 'mono' | 'vivid';

export interface Palette {
  id: string;
  name: string;
  mood: Mood;
  bg: string;
  bg2: string;
  fg: string;
  sub: string;
  accent: string;
  highlight: string;
}

const p = (id: string, name: string, mood: Mood, bg: string, bg2: string, fg: string, sub: string, accent: string, highlight: string): Palette => ({ id, name, mood, bg, bg2, fg, sub, accent, highlight });

export const PALETTES: Palette[] = [
  // light
  p('paper', 'Paper', 'light', '#f7f3ea', '#ece2cf', '#1f1b16', '#7d7466', '#b4722a', '#f2c94c88'),
  p('chalk', 'Chalk', 'light', '#fbfbf8', '#eceee8', '#16181a', '#6b7075', '#2f6fde', '#9ec5ff88'),
  p('linen', 'Linen', 'light', '#f3efe6', '#e4dccb', '#2a2520', '#80766a', '#9c3d2e', '#f4a26188'),
  p('cloud', 'Cloud', 'light', '#eef2f6', '#dbe3ec', '#14202c', '#5e6b78', '#3b7dd8', '#a8d1ff88'),
  p('bone', 'Bone', 'light', '#f1ece2', '#e0d6c6', '#231f1a', '#7a7064', '#5b7553', '#c7dd8f88'),
  p('salt', 'Salt', 'light', '#f6f7f4', '#e6e9e1', '#1d211b', '#6c7167', '#c0563b', '#ffb49988'),
  // dark
  p('ink', 'Ink', 'dark', '#141414', '#262626', '#f2efe8', '#9a958a', '#e0a458', '#e0a45866'),
  p('midnight', 'Midnight', 'dark', '#0f1424', '#1d2540', '#eef1fb', '#8e98b8', '#7aa2ff', '#7aa2ff55'),
  p('forest-night', 'Forest night', 'dark', '#0f1a14', '#1b2e22', '#e9f3ec', '#8fa897', '#6fcf97', '#6fcf9755'),
  p('wine', 'Wine', 'dark', '#1f0d14', '#3a1626', '#f7e9ee', '#b58c9b', '#ff7aa8', '#ff7aa855'),
  p('coal', 'Coal', 'dark', '#1a1a1d', '#2b2b31', '#f4f4f6', '#9d9da6', '#f7d154', '#f7d15455'),
  p('deep-sea', 'Deep sea', 'dark', '#061a24', '#0c3040', '#e6f6fb', '#86aab8', '#4dd0e1', '#4dd0e155'),
  // neon
  p('synth', 'Synth', 'neon', '#0d0221', '#2a0845', '#f6f1ff', '#b39ddb', '#ff2bd6', '#ff2bd655'),
  p('acid', 'Acid', 'neon', '#050505', '#151a05', '#eaff00', '#a3b300', '#00ffa3', '#00ffa355'),
  p('arcade', 'Arcade', 'neon', '#090914', '#1a1440', '#e8f9ff', '#8fb3cc', '#00e5ff', '#00e5ff55'),
  p('laser', 'Laser', 'neon', '#10000a', '#2a0018', '#ffe6f5', '#d68fb6', '#ff0055', '#ff005555'),
  p('toxic', 'Toxic', 'neon', '#020d06', '#06240f', '#d9ffe5', '#7fcf98', '#39ff14', '#39ff1455'),
  p('ultraviolet', 'Ultraviolet', 'neon', '#0a0418', '#1c0b3d', '#f1e8ff', '#a690d1', '#b026ff', '#b026ff55'),
  // pastel
  p('peach', 'Peach', 'pastel', '#ffe5d9', '#ffd1c1', '#3b2620', '#8a6458', '#e0705a', '#ffffff99'),
  p('mint', 'Mint', 'pastel', '#dcf5ea', '#c4ecd9', '#173326', '#5d8371', '#2e9e6d', '#ffffffaa'),
  p('lilac', 'Lilac', 'pastel', '#ece4fb', '#dccff5', '#2a2140', '#6e6290', '#8a63d2', '#ffffffaa'),
  p('sky', 'Sky', 'pastel', '#dceefb', '#c4e2f7', '#13293a', '#5a7890', '#2f80c8', '#ffffffaa'),
  p('butter', 'Butter', 'pastel', '#fff4cc', '#ffeaa6', '#3a3010', '#857640', '#d4a017', '#ffffffaa'),
  p('blush', 'Blush', 'pastel', '#fde2ea', '#f9cad8', '#3d1f29', '#8c6170', '#d1497a', '#ffffffaa'),
  // earthy
  p('terracotta', 'Terracotta', 'earthy', '#e9d5c3', '#d9b99e', '#2e1b12', '#7a5844', '#b0502b', '#f0a07088'),
  p('olive', 'Olive', 'earthy', '#e3e2cc', '#cfcdae', '#23251a', '#686b53', '#6b7a2c', '#c9d48a88'),
  p('clay', 'Clay', 'earthy', '#ead8c8', '#dcc1a9', '#2c1d14', '#7b5f4c', '#9a5b3c', '#e8b58a88'),
  p('moss', 'Moss', 'earthy', '#dfe5d3', '#c9d3b8', '#1c2414', '#5e6b50', '#4d7339', '#b7d39188'),
  p('sand', 'Sand', 'earthy', '#efe3cc', '#e2d0ae', '#2b2416', '#7c6f55', '#a3742c', '#f3c56b88'),
  p('rust', 'Rust', 'earthy', '#3a2016', '#55301f', '#f6e6d8', '#c19d86', '#ff8a4c', '#ff8a4c55'),
  // mono
  p('newsprint', 'Newsprint', 'mono', '#f2f2f0', '#e2e2df', '#111111', '#666666', '#111111', '#11111122'),
  p('graphite', 'Graphite', 'mono', '#2b2b2b', '#3d3d3d', '#f5f5f5', '#a8a8a8', '#ffffff', '#ffffff33'),
  p('silver', 'Silver', 'mono', '#d9dadc', '#c5c7ca', '#141518', '#5c5e63', '#141518', '#14151822'),
  p('noir', 'Noir', 'mono', '#000000', '#161616', '#ffffff', '#9a9a9a', '#ffffff', '#ffffff33'),
  p('fog', 'Fog', 'mono', '#e8e8e8', '#d4d4d4', '#1c1c1c', '#6a6a6a', '#1c1c1c', '#1c1c1c22'),
  p('smoke', 'Smoke', 'mono', '#4a4a4a', '#5e5e5e', '#ffffff', '#cfcfcf', '#ffffff', '#ffffff33'),
  // vivid
  p('cobalt', 'Cobalt', 'vivid', '#1c3dd6', '#3b5bff', '#ffffff', '#c9d3ff', '#ffd23f', '#ffd23f66'),
  p('tomato', 'Tomato', 'vivid', '#c8321f', '#e0472f', '#ffffff', '#ffd6cf', '#ffe66d', '#ffe66d66'),
  p('emerald', 'Emerald', 'vivid', '#0b7350', '#0e8a5f', '#ffffff', '#c8f2df', '#ffe066', '#ffe06666'),
  p('tangerine', 'Tangerine', 'vivid', '#ff8a00', '#ffa733', '#1d1200', '#4d3300', '#ffffff', '#ffffff88'),
  p('magenta', 'Magenta', 'vivid', '#c2185b', '#e91e63', '#ffffff', '#ffc7da', '#ffeb3b', '#ffeb3b66'),
  p('sunset', 'Sunset', 'vivid', '#ff5f6d', '#ffc371', '#2a0c10', '#5c2a20', '#ffffff', '#ffffff88'),
  p('lagoon', 'Lagoon', 'vivid', '#007f7f', '#009494', '#ffffff', '#c6f5f1', '#ffde59', '#ffde5966'),
];

export const MOODS: Mood[] = ['light', 'dark', 'neon', 'pastel', 'earthy', 'mono', 'vivid'];
