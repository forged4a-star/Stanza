/** Short text for world cards. */
const DAY = 86_400_000;

const startOfDay = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export function openedLabel(at: number, now = Date.now()): string {
  if (!at) return 'Never opened';
  const days = Math.round((startOfDay(now) - startOfDay(at)) / DAY);
  if (days <= 0) return 'Opened today';
  if (days === 1) return 'Opened yesterday';
  if (days < 45) return `Opened ${days} days ago`;
  const months = Math.round(days / 30);
  return months < 12 ? `Opened ${months} months ago` : `Opened ${Math.round(days / 365)} year${days >= 730 ? 's' : ''} ago`;
}

const n = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

export function countsLabel(c: { songs: number; ideas: number; setlists: number; characters: number; places: number; stories?: number; comics?: number }): string {
  const parts = [c.songs && n(c.songs, 'song'), c.stories && (c.stories === 1 ? '1 story' : `${c.stories} stories`), c.comics && n(c.comics, 'comic'), c.ideas && n(c.ideas, 'idea'), c.setlists && n(c.setlists, 'setlist'), c.characters && n(c.characters, 'character'), c.places && n(c.places, 'place')].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Empty so far';
}

/** Cover colours offered for a new world. */
export const WORLD_COLORS = ['#6b8afd', '#e0795b', '#4fae8a', '#c9a227', '#b06ad9', '#d9587a', '#3fa7c4', '#8a8f98'];
