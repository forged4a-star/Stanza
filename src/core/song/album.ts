/** An album as text to paste somewhere, and which songs are still loose. Pure. */

export const trackName = (title: string) => title.trim() || 'Untitled';

/** "Album name", then "1. First song" and so on. */
export const tracklistText = (name: string, titles: string[]) => [name, '', ...titles.map((x, i) => `${i + 1}. ${trackName(x)}`)].join('\n') + '\n';

/** Every song's words under its number and name, a rule between songs. `words` is the labelled words without the title. */
export const albumLyricsText = (name: string, songs: { title: string; words: string }[]) =>
  [name, ...songs.map((s, i) => `${i + 1}. ${trackName(s.title)}\n\n${s.words.trim() || '(no words yet)'}`)].join('\n\n---\n\n') + '\n';

/** The songs in no album, in the order they came. */
export function looseSongs<T extends { id: string }>(songs: T[], albums: { songIds: string[] }[]): T[] {
  const taken = new Set(albums.flatMap((a) => a.songIds));
  return songs.filter((s) => !taken.has(s.id));
}

const day = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);

/** "today", "yesterday", a weekday within the week, then the date. */
export function whenLabel(at: number, now = Date.now()): string {
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  const d = new Date(at);
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'short' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
}
