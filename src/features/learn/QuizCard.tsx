/** One multiple-choice question. Once answered, it explains your choice, the right one, and the rest. */
import { Text, View } from 'react-native';
import { plain, type Quiz } from '../../core/studio/content';
import { Button } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';
import { hearPhrase } from '../../core/studio/phrase';
import { hear, Option, Rich } from './parts';

export function QuizCard({ q, lead, picked, onPick, onSee, testID }: { q: Quiz; lead?: string; picked: number | null; onPick: (i: number) => void; onSee?: (heading: string) => void; testID: string }) {
  const t = useTheme();
  const [text, options, right, why, not = [], see, clips] = q;
  const told = picked !== null;
  const reason = (head: string, body: string, color: string) => (
    <View key={head} style={{ gap: 2 }}>
      <Text style={{ color, fontWeight: '700', fontSize: font.body }}>{head}</Text>
      <Rich html={body} style={{ fontSize: 16, lineHeight: 24 }} />
    </View>
  );
  const name = (i: number) => `“${plain(options[i])}”`;
  return (
    <View style={{ gap: space.sm, paddingVertical: space.sm }} testID={testID}>
      {lead && <Text style={{ color: t.accent, fontWeight: '700', fontSize: font.small }}>{lead}</Text>}
      <Rich html={text} style={{ fontWeight: '600', fontSize: 19, lineHeight: 27 }} />
      {!!clips?.length && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {clips.map(([label, spec, step]) => (
            <Button key={label} compact icon="play" title={label} onPress={() => hear(hearPhrase(spec, step))} testID={`${testID}-hear`} />
          ))}
        </View>
      )}
      {options.map((o, i) => (
        <Option key={i} label={plain(o)} state={!told ? 'open' : i === right ? 'right' : i === picked ? 'wrong' : 'other'} onPress={() => onPick(i)} testID={`${testID}-${i}`} />
      ))}
      {told && (
        <View style={{ gap: space.md, paddingTop: space.sm }} accessibilityLiveRegion="polite" testID={`${testID}-why`}>
          <Text style={{ color: t.text, fontSize: 18, fontWeight: '700' }}>{picked === right ? 'Correct.' : 'Not this time.'}</Text>
          {picked !== right && (not[picked] || not.length > 0) && reason(`You chose ${name(picked)}`, not[picked] || 'This one doesn’t fit the question.', t.danger)}
          {reason(`Why ${name(right)}`, why, t.ok)}
          {options.map((_, i) => (i !== right && i !== picked && not[i] ? reason(`Not ${name(i)}`, not[i]!, t.textDim) : null))}
          {picked !== right && see && onSee && <Button compact icon="arrow-up" title={`Go back to “${see}”`} onPress={() => onSee(see)} style={{ alignSelf: 'flex-start' }} testID={`${testID}-see`} />}
        </View>
      )}
    </View>
  );
}
