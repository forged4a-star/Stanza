/** Learn: lessons, ear training, the daily review, and songs worth studying. */
import { Text, View } from 'react-native';
import { alpha } from '../../ui/color';
import { Fill, Pressable } from '../../ui/motion';
import { router } from 'expo-router';
import { LESSONS, UNITS } from '../../core/studio/content';
import { DRILLS } from '../../core/studio/drills';
import { streak } from '../../core/studio/progress';
import { reviewDone, reviewPlan } from '../../core/studio/review';
import { LearnPage } from '../../features/learn/parts';
import { useStudio } from '../../store/studio';
import { Button, cardStyle, Chip, Group, Icon, IconButton, ListItem } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';

export default function Learn() {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const go = (to: string) => router.push(to as never);
  const done = LESSONS.filter((l) => s.done[l.id]).length;
  const next = LESSONS.find((l) => !s.done[l.id]) ?? LESSONS[0];
  const plan = reviewPlan(s).keys.length;
  const days = streak(s.days);
  return (
    <LearnPage title="Learn" testID="learn-page" right={<IconButton icon="search" label="Search lessons, terms and everything you've written" onPress={() => go('/search')} testID="learn-search" />}>
      {/* the one big thing: what to do next */}
      <View style={{ marginTop: space.xxl, gap: space.md }}>
        <Text style={[{ color: t.text, letterSpacing: -0.5 }, displayText(t, 46), { lineHeight: 50 }]} accessibilityRole="header">
          {done === LESSONS.length ? 'Every lesson done' : next.t}
        </Text>
        <Text style={{ color: t.textDim, fontSize: 18, lineHeight: 26 }}>{done === LESSONS.length ? 'Read any of them again, or keep your ear sharp.' : next.sum}</Text>
        <Button kind="primary" icon="play" title={done === LESSONS.length ? 'Read again' : done ? 'Continue' : 'Start'} onPress={() => go(`/learn/lesson/${next.id}`)} style={{ alignSelf: 'flex-start', minHeight: 56, paddingHorizontal: space.xxl }} testID="learn-continue" />
      </View>
      <View style={{ gap: space.sm, marginTop: space.lg }}>
        <Fill value={done / LESSONS.length} color={t.accent} track={alpha(t.text, 0.12)} height={4} />
        <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>
          {done} of {LESSONS.length} lessons finished{days > 1 ? ` · ${days} days of practice in a row` : ''}
        </Text>
      </View>

      <Pressable onPress={() => go('/learn/review')} accessibilityRole="button" testID="learn-review" style={[cardStyle(t, { padded: true }), { flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.lg, borderRadius: t.r.xl }]}>
        <Icon name="refresh" size={26} color={t.accent} />
        <View style={{ flex: 1 }}>
          <Text style={[{ color: t.text }, displayText(t, 21)]}>Daily review</Text>
          <Text style={{ color: t.textDim, fontSize: font.small + 1, lineHeight: 20 }}>{reviewDone(s) ? 'Done for today' : plan ? `${plan} question${plan === 1 ? '' : 's'}, a few minutes` : 'Starts after your first lesson quiz or ear training round'}</Text>
        </View>
        <Icon name="chevron-forward" size={20} color={t.textDim} />
      </Pressable>

      <Text style={[{ color: t.text, marginTop: space.xl }, displayText(t, 30)]} accessibilityRole="header">
        Ear training
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        {DRILLS.map((d) => (
          <Chip key={d.id} label={d.name} onPress={() => go(`/learn/ear?drill=${d.id}`)} testID={`learn-ear-${d.id}`} />
        ))}
      </View>

      {UNITS.map(([name, about], u) => (
        <View key={name} style={{ marginTop: space.xl }}>
          <Text style={[{ color: t.text }, displayText(t, 30)]} accessibilityRole="header">
            {name}
          </Text>
          <Text style={{ color: t.textDim, fontSize: font.body, marginBottom: space.md }}>{about}</Text>
          {LESSONS.filter((l) => l.u === u).map((l, i, all) => (
            <Step key={l.id} title={l.t} sub={`${l.mins} min · ${l.sum}`} state={s.done[l.id] ? 'done' : l.id === next.id ? 'next' : 'later'} last={i === all.length - 1} onPress={() => go(`/learn/lesson/${l.id}`)} testID={`lesson-${l.id}`} />
          ))}
        </View>
      ))}

      <Text style={[{ color: t.text, marginTop: space.xl }, displayText(t, 30)]} accessibilityRole="header">
        More
      </Text>
      <Group style={{ marginTop: 0 }}>
        <ListItem icon="school-outline" title="Study shelf" subtitle="Paste a song you admire and see how it is built" onPress={() => go('/study')} testID="learn-study" />
        <ListItem icon="book-outline" title="Glossary" subtitle="Every term in plain words" onPress={() => go('/learn/glossary')} testID="learn-glossary" />
        <ListItem icon="bulb-outline" title="Tips" subtitle="For practice, writing and listening" onPress={() => go('/learn/tips')} testID="learn-tips" />
        <ListItem icon="stats-chart-outline" title="Your progress" subtitle="Practice, accuracy and writing in one place" onPress={() => go('/progress')} testID="learn-progress" />
      </Group>
    </LearnPage>
  );
}

/** A lesson on the line that runs down the page. The line fills in behind you. */
function Step({ title, sub, state, last, onPress, testID }: { title: string; sub: string; state: 'done' | 'next' | 'later'; last: boolean; onPress: () => void; testID: string }) {
  const t = useTheme();
  const quiet = alpha(t.text, 0.18);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}${state === 'done' ? ', finished' : state === 'next' ? ', next' : ''}`} testID={testID} style={({ pressed }) => [{ flexDirection: 'row', gap: space.lg }, pressed && { opacity: 0.75 }]}>
      <View style={{ width: 28, alignItems: 'center' }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, marginTop: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: state === 'done' ? t.accent : 'transparent', borderWidth: state === 'done' ? 0 : 2, borderColor: state === 'next' ? t.accent : quiet }}>
          {state === 'done' && <Icon name="checkmark" size={17} color={t.accentText} />}
          {state === 'next' && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.accent }} />}
        </View>
        {!last && <View style={{ flex: 1, width: 2, marginVertical: 3, borderRadius: 1, backgroundColor: state === 'done' ? t.accent : quiet }} />}
      </View>
      <View style={{ flex: 1, paddingBottom: space.xl }}>
        <Text style={[{ color: t.text }, displayText(t, 19)]}>{title}</Text>
        <Text style={{ color: t.textDim, fontSize: font.small + 1, lineHeight: 20 }}>{sub}</Text>
      </View>
    </Pressable>
  );
}
