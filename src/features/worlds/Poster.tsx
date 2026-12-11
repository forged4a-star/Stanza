/** A world's poster: its colour as a deep gradient with a halftone texture, for the poster layouts. */
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { mix } from '../../ui/color';
import type { Theme } from '../../ui/theme';

const fx = (o: object) => o as ViewStyle;

/** The poster fill for a world: Open World is a neutral grey, others take their colour. */
export function posterFill(t: Theme, color: string | null): string {
  if (!color) return `linear-gradient(160deg, ${mix(t.bg, '#5a5d66', 0.55)} 0%, ${mix(t.bg, '#3a3c42', 0.35)} 100%)`;
  return `linear-gradient(160deg, ${mix(color, t.bg, 0.35)} 0%, ${mix(color, t.bg, 0.78)} 100%)`;
}

export function Poster({ t, color, style, children }: { t: Theme; color: string | null; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const dots = t.preset.halftone === 'off' ? null : t.preset.halftone === 'strong' ? 0.32 : 0.2;
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: t.surface2 }, fx({ backgroundImage: posterFill(t, color) }), style]}>
      {dots !== null && (
        <View
          pointerEvents="none"
          style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, fx({ backgroundImage: `radial-gradient(circle, rgba(0,0,0,${dots}) 1.1px, transparent 1.6px)`, backgroundSize: '7px 7px' })]}
        />
      )}
      {children}
    </View>
  );
}
