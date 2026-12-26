/** The songwriting track on the Learn page: what's next, then every level down one line. */
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { craftDone, craftFull, craftGate, LEVELS, nextCraft, SONGCRAFT } from '../../core/studio/songcraft';
import { useStudio } from '../../store/studio';
import { alpha } from '../../ui/color';
import { toast } from '../../ui/Dialogs';
import { Button } from '../../ui/kit';
import { Fill } from '../../ui/motion';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { Step } from './Step';

const go = (id: string) => router.push(`/learn/lesson/${id}` as never);

export function CraftHero() {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const next = nextCraft(s);
  const done = craftDone(s);
  const drill = next && s.done[next.id];
  return (
    <>
      <View style={{ marginTop: space.xxl, gap: space.md }}>
        <Text style={[{ color: t.text, letterSpacing: -0.5 }, displayText(t, 46), { lineHeight: 50 }]} accessibilityRole="header" testID="craft-next">
          {next ? next.t : 'You finished the track'}
        </Text>
        <Text style={{ color: t.textDim, fontSize: 18, lineHeight: 26 }}>{!next ? 'Every lesson and every project. Go and write.' : drill ? `The quiz is passed. Its drill opens the next level: ${next.drill}` : next.sum}</Text>
        <Button kind="primary" icon="play" title={!next ? 'Read again' : done ? 'Continue' : 'Start'} onPress={() => go((next ?? SONGCRAFT[0]).id)} style={{ alignSelf: 'flex-start', minHeight: 56, paddingHorizontal: space.xxl }} testID="craft-continue" />
      </View>
      <View style={{ gap: space.sm, marginTop: space.lg }}>
        <Fill value={done / SONGCRAFT.length} color={t.accent} track={alpha(t.text, 0.12)} height={4} />
        <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>
          {done} of {SONGCRAFT.length} lessons finished
        </Text>
      </View>
    </>
  );
}

export function CraftPath() {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const next = nextCraft(s);
  return (
    <>
      {LEVELS.map(([name, goal], u) => {
        const all = SONGCRAFT.filter((l) => l.u === u);
        const first = craftGate(s, all[0]);
        return (
          <View key={name} style={{ marginTop: space.xl }} testID={`level-${u + 1}`}>
            <Text style={[{ color: t.text }, displayText(t, 30)]} accessibilityRole="header">
              {name}
            </Text>
            <Text style={{ color: t.textDim, fontSize: font.body, lineHeight: 23, marginBottom: space.lg }}>
              {goal}
              {!first.open && `. ${first.why}`}
            </Text>
            {all.map((l, i) => {
              const gate = craftGate(s, l);
              return (
                <Step
                  key={l.id}
                  title={l.t}
                  sub={`${l.no} · ${l.mins} min${l.project ? ' · project' : ''}`}
                  state={craftFull(s, l) ? 'done' : l === next ? 'next' : gate.open ? 'later' : 'locked'}
                  last={i === all.length - 1}
                  onPress={() => (gate.open ? go(l.id) : toast(gate.why))}
                  testID={`lesson-${l.id}`}
                />
              );
            })}
          </View>
        );
      })}
    </>
  );
}
