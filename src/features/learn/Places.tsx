/** Links between a band lesson and the rest of Learn, in both directions. */
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { bandPart, placeOf, usedBy } from '../../core/studio/band';
import { cardStyle, Icon } from '../../ui/kit';
import { Pressable } from '../../ui/motion';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { Rich } from './parts';

function PlaceRow({ title, why, onPress, testID, first }: { title: string; why: string; onPress: () => void; testID: string; first: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={`${title}. ${why}`} testID={testID} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderTopColor: t.border, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: t.accent, fontSize: 17, lineHeight: 23, fontWeight: '700' }}>{title}</Text>
        <Rich html={why} style={{ color: t.textDim, fontSize: 15, lineHeight: 21 }} />
      </View>
      <Icon name="chevron-forward" size={20} color={t.textDim} />
    </Pressable>
  );
}

const ORDER = ['Music theory', 'Ear training', 'Songwriting', 'Band'];

/** "Uses from music theory": each opens the exact part of the lesson it leans on. */
export function Uses({ uses }: { uses: [string, string][] }) {
  const t = useTheme();
  const all = uses.flatMap(([ref, why]) => {
    const p = placeOf(ref);
    return p ? [{ ...p, ref, why }] : [];
  });
  return (
    <View style={{ gap: space.md, marginTop: space.lg }} testID="lesson-uses">
      {ORDER.map((from) => {
        const here = all.filter((p) => p.from === from || p.from.startsWith(`${from} ·`));
        return here.length ? (
          <View key={from} style={cardStyle(t, { padded: true })}>
            <Text style={[{ color: t.text, marginBottom: 4 }, displayText(t, 19)]} accessibilityRole="header">
              {from === 'Music theory' ? 'Uses from music theory' : from === 'Ear training' ? 'Train your ear for it' : from === 'Songwriting' ? 'From songwriting' : 'From other parts of the band'}
            </Text>
            {here.map((p, i) => (
              <PlaceRow key={p.ref} first={!i} title={from === 'Band' ? `${p.from.slice(7)}: ${p.title}` : p.title} why={p.why} onPress={() => router.push(p.route as never)} testID={`use-${p.ref}`} />
            ))}
          </View>
        ) : null;
      })}
    </View>
  );
}

/** On a music or songwriting lesson: where the band puts it to use. */
export function UsedInBand({ id }: { id: string }) {
  const t = useTheme();
  const all = usedBy(id);
  if (!all.length) return null;
  return (
    <View style={[cardStyle(t, { padded: true }), { marginTop: space.xl }]} testID="used-in-band">
      <Text style={[{ color: t.text, marginBottom: 4 }, displayText(t, 19)]} accessibilityRole="header">
        Put it to use in the band
      </Text>
      {all.slice(0, 5).map((l, i) => (
        <PlaceRow key={l.id} first={!i} title={`${bandPart(l.part)!.name}: ${l.t}`} why={l.sum} onPress={() => router.push(`/learn/lesson/${l.id}` as never)} testID={`band-link-${l.id}`} />
      ))}
    </View>
  );
}
