/** Text width in the browser: the real font, measured on a canvas (the same as the PC export). */
import type { Look } from '../core/video/looks';
import { estimateWidth, fontFor } from '../core/video/measure';

let ctx: CanvasRenderingContext2D | null = null;

export function measurer(look: Look): (w: string, size: number) => number {
  const family = fontFor(look, 3);
  return (w, size) => {
    try {
      ctx = ctx ?? document.createElement('canvas').getContext('2d');
      if (!ctx) throw new Error('no canvas');
      ctx.font = `${size}px ${family}`;
      return ctx.measureText(w).width;
    } catch {
      return estimateWidth(w, size, look.font, true);
    }
  };
}
