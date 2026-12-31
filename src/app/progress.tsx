/** Progress: one streak, with writing and practice shown separately. */
import { alpha } from '../ui/color';
import { Fill } from '../ui/motion';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { LESSONS, UNITS } from '../core/studio/content';
import { craftDone, LEVELS, SONGCRAFT } from '../core/studio/songcraft';
import { BAND, BAND_PARTS, bandDone, inPart } from '../core/studio/band';
import { DRILLS } from '../core/studio/drills';
import { dayKey, streak } from '../core/studio/progress';
import { activeDays } from '../core/stats/active';
import { LearnPage } from '../features/learn/parts';
import { WeekBars } from '../features/stats/WeekBars';
import { WritingStats } from '../features/stats/WritingStats';
import { useStudio } from '../store/studio';
import { useWriting } from '../store/writing';
import { ListItem, SectionTitle } from '../ui/kit';
import { displayText, font, useTheme } from '../ui/theme';

export default function Progress() {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const log = useWriting((x) => x.log);
  useEffect(() => void useWriting.getState().load(), []);
  const run = streak(activeDays(log, s.days));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    const n = s.days[dayKey(d)] ?? 0;
    return { key: dayKey(d), label: d.toLocaleDateString('en-US', { weekday: 'short' }), value: n, say: `${n} answered` };
  });
  const answered = week.reduce((n, d) => n + d.value, 0);
  const sums = DRILLS.map((d) => {
    const all = Object.values(s.stats[d.id] ?? {});
    return { d, right: all.reduce((n, x) => n + x[0], 0), asked: all.reduce((n, x) => n + x[1], 0) };
  }).filter((x) => x.asked);
  const line = (text: string, testID?: string) => (
    <Text style={{ color: t.text, fontSize: font.body }} testID={testID}>
      {text}
    </Text>
  );
  return (
    <LearnPage title="Your progress" testID="progress-page" home="/worlds">
      <Text style={[{ color: t.text }, displayText(t, 46)]} accessibilityRole="header" testID="stat-streak">
        {run ? `${run} ${run === 1 ? 'day' : 'days'} in a row` : 'Start a streak today'}
      </Text>
      <Text style={{ color: t.textDim, fontSize: font.body, lineHeight: 23 }}>A day counts when you write for a minute or answer a practice question.</Text>
      <WritingStats />
      <View style={{ gap: 6 }}>
        <SectionTitle>Practice this week</SectionTitle>
        <WeekBars label="Questions answered per day" days={week} least={10} />
        {line(`${answered} ${answered === 1 ? 'question' : 'questions'} answered`)}
      </View>
      <View style={{ gap: 6 }}>
        <SectionTitle>Music lessons</SectionTitle>
        {line(`${LESSONS.filter((l) => s.done[l.id]).length} of ${LESSONS.length} finished`, 'stat-lessons')}
        {UNITS.map(([name], u) => {
          const all = LESSONS.filter((l) => l.u === u);
          const done = all.filter((l) => s.done[l.id]).length;
          return <Bar key={name} label={name} share={done / all.length} text={`${done}/${all.length}`} />;
        })}
      </View>
      <View style={{ gap: 6 }}>
        <SectionTitle>Songwriting lessons</SectionTitle>
        {line(`${craftDone(s)} of ${SONGCRAFT.length} finished`, 'stat-craft')}
        {LEVELS.map(([name], u) => {
          const all = SONGCRAFT.filter((l) => l.u === u);
          const done = all.filter((l) => s.done[l.id]).length;
          return <Bar key={name} label={name} share={done / all.length} text={`${done}/${all.length}`} />;
        })}
      </View>
      <View style={{ gap: 6 }}>
        <SectionTitle>Band lessons</SectionTitle>
        {line(`${bandDone(s)} of ${BAND.length} finished`, 'stat-band')}
        {BAND_PARTS.map((p) => {
          const all = inPart(p.id).length;
          const done = bandDone(s, p.id);
          return <Bar key={p.id} label={p.name} share={done / all} text={`${done}/${all}`} />;
        })}
      </View>
      <View style={{ gap: 6 }}>
        <SectionTitle>Ear training accuracy</SectionTitle>
        {sums.length ? sums.map((x) => <Bar key={x.d.id} label={x.d.name} share={x.right / x.asked} text={`${Math.round((100 * x.right) / x.asked)}%`} />) : <Text style={{ color: t.textDim, fontSize: font.body }}>Do a round of ear training and your accuracy shows here.</Text>}
      </View>
      <ListItem icon="school-outline" title="Go to Learn" onPress={() => router.push('/learn' as never)} testID="progress-learn" />
    </LearnPage>
  );
}

function Bar({ label, share, text }: { label: string; share: number; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 }} accessible accessibilityLabel={`${label}: ${text}`}>
      <Text style={{ color: t.text, flex: 1, fontSize: font.body }}>{label}</Text>
      <Fill value={share} height={6} color={t.accent} track={alpha(t.text, 0.12)} style={{ width: 120 }} />
      <Text style={{ color: t.textDim, width: 48, textAlign: 'right' }}>{text}</Text>
    </View>
  );
}
