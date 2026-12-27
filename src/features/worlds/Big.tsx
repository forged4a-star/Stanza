/** A world's name, as large as its longest word allows. The same on the opening and inside the world. */
import { Text, useWindowDimensions } from 'react-native';
import { displayText, useTheme } from '../../ui/theme';

export function Big({ children, max = 84, testID }: { children: string; max?: number; testID?: string }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  // long names step down so they stay on the panel
  const size = Math.min(max, Math.max(38, (width * 1.5) / Math.max(5, Math.max(...children.split(' ').map((w) => w.length)) + 1)));
  return (
    <Text style={[{ color: t.text, letterSpacing: -1 }, displayText(t, size), { lineHeight: size * 1.06 }]} numberOfLines={4} accessibilityRole="header" pointerEvents="none" testID={testID}>
      {children}
    </Text>
  );
}
