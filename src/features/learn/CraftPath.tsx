/** The songwriting track on the Learn page: what's next, the three ways in, and every level down one line. */
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { craftDone, craftFull, LEVELS, nextCraft, SONGCRAFT, type CraftLesson } from '../../core/studio/songcraft';
import { drillOrder, nextMix } from '../../core/mix/lessons';
import { useStudio } from '../../store/studio';
import { alpha } from '../../ui/color';
import { Button } from '../../ui/kit';
import { Fill, Pressable } from '../../ui/motion';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { Step } from './Step';

const go = (id: string) => router.push(`/learn/lesson/${id}` as never);

/** `from`: the lessons a player needs, when Learn is filtered. */
export function CraftHero({ from = SONGCRAFT }: { from?: CraftLesson[] }) {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const next = nextCraft(s, from);
  const done = craftDone(s, from);
  const drill = next && s.done[next.id];
  return (
    <>
      <View style={{ marginTop: space.xxl, gap: space.md }}>
        <Text style={[{ color: t.text, letterSpacing: -0.5 }, displayText(t, 46), { lineHeight: 50 }]} accessibilityRole="header" testID="craft-next">
          {next ? next.t : from === SONGCRAFT ? 'You finished the track' : 'All done for your part'}
        </Text>
        <Text style={{ color: t.textDim, fontSize: 18, lineHeight: 26 }}>{!next ? 'Every lesson and every project. Go and write.' : drill ? `The quiz is passed. What’s left is its drill: ${next.drill}` : next.sum}</Text>
        <Button kind="primary" icon="play" title={!next ? 'Read again' : done ? 'Continue' : 'Start'} onPress={() => go((next ?? from[0]).id)} style={{ alignSelf: 'flex-start', minHeight: 56, paddingHorizontal: space.xxl }} testID="craft-continue" />
      </View>
      <View style={{ gap: space.sm, marginTop: space.lg }}>
        <Fill value={done / from.length} color={t.accent} track={alpha(t.text, 0.12)} height={4} />
        <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>
          {done} of {from.length} lessons finished
        </Text>
      </View>
    </>
  );
}

/** Read about it, train it, or make a song with it. */
export function CraftWays() {
  const t = useTheme();
  const drill = useStudio((x) => drillOrder(x.s.prac)[0]);
  const mix = useStudio((x) => nextMix(x.s.done).lesson);
  const ways = [
    { id: 'textbook', title: 'Textbook', sub: 'Every lesson, to read or look something up', to: '/learn/textbook' },
    { id: 'practice', title: 'Practice', sub: `Make something small. Next: ${drill.title.toLowerCase()}`, to: '/learn/practice' },
    { id: 'mix', title: 'Mix', sub: 'Write a new song with a coach beside you', to: `/mix/${mix}` },
  ];
  return (
    <View style={{ marginTop: space.xl }}>
      {ways.map((w) => (
        <Pressable key={w.id} onPress={() => router.push(w.to as never)} style={{ minHeight: 84, justifyContent: 'center' }} accessibilityRole="button" testID={`way-${w.id}`}>
          <Text style={[{ color: t.text }, displayText(t, 28)]}>{w.title}</Text>
          <Text style={{ color: t.textDim, fontSize: font.body, lineHeight: 23 }}>{w.sub}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function CraftPath({ from = SONGCRAFT }: { from?: CraftLesson[] }) {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const next = nextCraft(s, from);
  return (
    <>
      {LEVELS.map(([name, goal], u) => {
        const all = from.filter((l) => l.u === u);
        if (!all.length) return null;
        return (
          <View key={name} style={{ marginTop: space.xl }} testID={`level-${u + 1}`}>
            <Text style={[{ color: t.text }, displayText(t, 30)]} accessibilityRole="header">
              {name}
            </Text>
            <Text style={{ color: t.textDim, fontSize: font.body, lineHeight: 23, marginBottom: space.lg }}>
              {goal}
            </Text>
            {all.map((l, i) => (
              <Step
                key={l.id}
                title={l.t}
                sub={`${l.no} · ${l.mins} min${l.project ? ' · project' : ''}`}
                state={craftFull(s, l) ? 'done' : l === next ? 'next' : 'later'}
                last={i === all.length - 1}
                onPress={() => go(l.id)}
                testID={`lesson-${l.id}`}
              />
            ))}
          </View>
        );
      })}
    </>
  );
}
