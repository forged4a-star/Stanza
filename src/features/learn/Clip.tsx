/** A lesson's "Hear it": the whole thing, or any one of its chords, straight or as an arpeggio. */
import { useState } from 'react';
import { Text, View } from 'react-native';
import { plain } from '../../core/studio/content';
import { arpeggiate, clipChords, hearPhrase, phraseOf, type Phrase } from '../../core/studio/phrase';
import { useSettings } from '../../store/settings';
import { alpha } from '../../ui/color';
import { Button, Icon } from '../../ui/kit';
import { Pressable, tick } from '../../ui/motion';
import { font, space, useTheme } from '../../ui/theme';
import { hear } from './parts';

/** Plays an example the way the arpeggio switch says. */
export function hearExample(p: Phrase, onStep?: (i: number | null) => void, inTime = false) {
  hear(useSettings.getState().arpeggio ? arpeggiate(p, inTime) : p, onStep);
}

/** One choice for every example, so it is set once. */
export function ArpeggioRow() {
  const t = useTheme();
  const on = useSettings((s) => s.arpeggio);
  const set = useSettings((s) => s.set);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm }}>
      <Pressable
        onPress={() => (tick(), set({ arpeggio: !on }))}
        accessibilityRole="switch"
        accessibilityState={{ checked: on }}
        aria-checked={on}
        accessibilityLabel="Arpeggio"
        testID="arpeggio"
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingLeft: space.xs, paddingRight: space.sm }}
      >
        <View style={{ width: 38, height: 22, borderRadius: 11, padding: 3, alignItems: on ? 'flex-end' : 'flex-start', backgroundColor: on ? t.accent : alpha(t.text, 0.18) }}>
          <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: on ? t.accentText : t.text }} />
        </View>
        <Text style={{ color: t.text, fontSize: font.body, fontWeight: '600' }}>Arpeggio</Text>
      </Pressable>
      <Text style={{ color: t.textDim, fontSize: font.small }}>{on ? 'One note at a time' : 'Press any chord to hear it'}</Text>
    </View>
  );
}

export function Clip({ clip: [label, spec, step] }: { clip: [string, string, number?] }) {
  const t = useTheme();
  const [hit, setHit] = useState<number | null>(null);
  const parts = clipChords(plain(label), spec);
  const all = () => hearExample(hearPhrase(spec, step), setHit);
  if (!parts) return <Button icon="play" title={plain(label)} onPress={all} />;
  // the phrase counts every note and rest; the buttons are only its chords
  const at = spec.split(' ').flatMap((g, i) => (g.includes('+') ? [i] : []));
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', gap: 4, padding: 4, borderRadius: 26, backgroundColor: t.surface2 }} testID="clip">
      <Pressable onPress={all} accessibilityRole="button" accessibilityLabel={`Play ${plain(label)}`} testID="clip-all" style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: space.md }}>
        <Icon name="play" size={18} color={t.text} />
        {!!parts.lead && <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700', flexShrink: 1 }}>{parts.lead}</Text>}
      </Pressable>
      {parts.chords.map((c, k) => (
        <Pressable
          key={k}
          onPress={() => hearExample(phraseOf([c.notes]).map((e) => ({ ...e, i: at[k] })), setHit)}
          accessibilityRole="button"
          accessibilityLabel={`Play ${c.name}`}
          testID={`clip-chord-${k}`}
          style={({ pressed }) => ({ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 22, backgroundColor: alpha(hit === at[k] || pressed ? t.accent : t.text, hit === at[k] || pressed ? 0.28 : 0.07) })}
        >
          <Text style={{ color: t.text, fontSize: parts.named ? font.body : font.small + 1, fontWeight: parts.named ? '700' : '500' }}>{c.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}
