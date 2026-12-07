/** Which bundled font family draws a card's text at a weight. */
import type { FontId } from '../../core/cards/spec';
import { FONT_FAMILIES } from '../../ui/fontFamilies';

export function familyFor(font: FontId, weight: 1 | 2 | 3): string | undefined {
  const f = FONT_FAMILIES[font];
  return weight === 1 ? f.regular : f.bold;
}

/** CSS font shorthand for a canvas (web export). */
export function cssFont(font: FontId, weight: 1 | 2 | 3, size: number): string {
  const fam = familyFor(font, weight);
  return fam ? `${size}px ${fam}` : `${weight > 1 ? 'bold ' : ''}${size}px system-ui, sans-serif`;
}

/** CSS linear-gradient angle (0 = towards the top, 90 = towards the right) as a start and end point in a w×h box. */
export function gradientLine(angle: number, w: number, h: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
  return { x1: w / 2 - dx * half, y1: h / 2 - dy * half, x2: w / 2 + dx * half, y2: h / 2 + dy * half };
}

/** Split #rrggbbaa into a colour and an opacity (SVG stops and fills want them apart). */
export function splitAlpha(c: string): { colour: string; opacity: number } {
  if (c === 'none') return { colour: 'none', opacity: 1 };
  if (c.length === 9) return { colour: c.slice(0, 7), opacity: parseInt(c.slice(7), 16) / 255 };
  return { colour: c, opacity: 1 };
}
