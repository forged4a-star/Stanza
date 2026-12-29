import { ACCENT_SWATCHES } from '../../ui/tweaks';

/** The colour a song keeps everywhere it is listed. */
export const songColor = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return ACCENT_SWATCHES[h % ACCENT_SWATCHES.length];
};
