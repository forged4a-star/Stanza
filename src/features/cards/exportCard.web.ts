/** Browser: each card is drawn on a canvas and downloaded as a PNG. */
import type { Op } from '../../core/cards/scene';
import { shareFile } from '../../platform/share';
import { sceneToPng } from './sceneCanvas.web';

export interface CardPage {
  ops: Op[];
  width: number;
  height: number;
  ref?: { current: unknown };
}

export async function cardPng(page: CardPage): Promise<Uint8Array> {
  return sceneToPng(page.ops, page.width, page.height);
}

export async function exportCards(pages: CardPage[], name: string, _opts: { noShare?: boolean } = {}): Promise<{ saved: number; where: 'downloads' | 'gallery' }> {
  for (let i = 0; i < pages.length; i++) {
    const bytes = await cardPng(pages[i]);
    await shareFile(`${name}${pages.length > 1 ? ` (${i + 1} of ${pages.length})` : ''}.png`, 'image/png', bytes);
  }
  return { saved: pages.length, where: 'downloads' };
}

export const savesToGallery = false;
