/**
 * Text width without a font engine (the in-app preview has no synchronous
 * text measuring). Close enough for laying out the preview; the exporters use
 * their real font engines with the same layout rule.
 */
import type { Look } from './looks';

const FAMILIES: Record<Look['font'], { regular: string; bold: string; factor: number }> = {
  Inter: { regular: 'Inter_400Regular', bold: 'Inter_600SemiBold', factor: 1 },
  SpaceGrotesk: { regular: 'SpaceGrotesk_500Medium', bold: 'SpaceGrotesk_700Bold', factor: 1.02 },
  Caveat: { regular: 'Caveat_500Medium', bold: 'Caveat_700Bold', factor: 0.8 },
  JetBrainsMono: { regular: 'JetBrainsMono_400Regular', bold: 'JetBrainsMono_700Bold', factor: 1 },
  Lora: { regular: 'Lora_400Regular', bold: 'Lora_600SemiBold', factor: 1.02 },
};

/** The bundled font family to draw a look at a weight (1 regular, 2–3 bold). */
export const fontFor = (look: Look, weight: 1 | 2 | 3) => (weight === 1 ? FAMILIES[look.font].regular : FAMILIES[look.font].bold);

function unit(ch: string): number {
  if (ch === ' ') return 0.3;
  if ('ilI.,\'!|:;'.includes(ch)) return 0.28;
  if ('fjrt()[]-'.includes(ch)) return 0.38;
  if ('mwMW'.includes(ch)) return 0.85;
  if (/[0-9]/.test(ch)) return 0.56;
  if (/[A-Z]/.test(ch)) return 0.68;
  return 0.57;
}

export function estimateWidth(text: string, size: number, font: Look['font'], bold = false): number {
  const perChar = font === 'JetBrainsMono' ? () => 0.6 : unit;
  let w = 0;
  for (const ch of text) w += perChar(ch);
  return w * size * FAMILIES[font].factor * (bold ? 1.06 : 1);
}
