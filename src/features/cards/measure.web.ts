/** Browser: lay cards out with the real fonts, measured on a canvas (the same engine the PNG export draws with). */
import { setCardMeasurer } from '../../core/cards/layout';
import { cssFont } from './fonts';

let ctx: CanvasRenderingContext2D | null = null;

export function enableRealMeasuring(): void {
  if (typeof document === 'undefined') return;
  ctx = ctx ?? document.createElement('canvas').getContext('2d');
  if (!ctx) return;
  const c = ctx;
  setCardMeasurer((text, size, font, weight) => {
    c.font = cssFont(font, weight, size);
    return c.measureText(text).width;
  });
  // widths measured before a font finished loading are wrong: measure again once they are in
  void document.fonts?.ready.then(() => setCardMeasurer((text, size, font, weight) => {
    c.font = cssFont(font, weight, size);
    return c.measureText(text).width;
  }));
}
