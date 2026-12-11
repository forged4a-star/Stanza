/** Text width for laying out video lyrics on the phone: an estimate (no synchronous font measuring). */
import type { Look } from '../core/video/looks';
import { estimateWidth } from '../core/video/measure';

export function measurer(look: Look): (w: string, size: number) => number {
  return (w, size) => estimateWidth(w, size, look.font, true);
}
