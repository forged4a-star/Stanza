/** Phone: each card's on-screen SVG is turned into a PNG and saved to the gallery (or shared). */
import { File, Paths } from 'expo-file-system';
import type { Op } from '../../core/cards/scene';
import { safeFileName } from '../../core/export/formats';
import { shareFile } from '../../platform/share';
import { saveToGallery } from '../../video/save';
import { base64ToBytes } from '../export/cardImage';

export interface CardPage {
  ops: Op[];
  width: number;
  height: number;
  ref?: { current: unknown };
}

export function cardPng(page: CardPage): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const svg = page.ref?.current as { toDataURL?: (cb: (b64: string) => void, o?: { width?: number; height?: number }) => void } | null;
    if (!svg?.toDataURL) return reject(new Error('The picture is not ready yet.'));
    try {
      svg.toDataURL((b64) => resolve(base64ToBytes(b64)), { width: page.width, height: page.height });
    } catch (e) {
      reject(e);
    }
  });
}

export async function exportCards(pages: CardPage[], name: string, opts: { noShare?: boolean } = {}): Promise<{ saved: number; where: 'downloads' | 'gallery' }> {
  if (pages.length === 1 && !opts.noShare) {
    // a single card goes straight to the share sheet (save to gallery is one of its choices)
    await shareFile(`${safeFileName(name)}.png`, 'image/png', await cardPng(pages[0]));
    return { saved: 1, where: 'gallery' };
  }
  let saved = 0;
  for (let i = 0; i < pages.length; i++) {
    const bytes = await cardPng(pages[i]);
    const f = new File(Paths.cache, pages.length > 1 ? `${safeFileName(name)} ${i + 1} of ${pages.length}.png` : `${safeFileName(name)}.png`);
    if (f.exists) f.delete();
    f.create();
    f.write(bytes);
    if (await saveToGallery(f.uri)) saved++;
  }
  return { saved, where: 'gallery' };
}

export const savesToGallery = true;
