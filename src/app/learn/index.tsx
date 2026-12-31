/** Learn: music, songwriting and band lessons, ear training, the daily review, and songs worth studying. */
import { Text, View } from 'react-native';
import { alpha } from '../../ui/color';
import { Fill, Pressable, Rise } from '../../ui/motion';
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { LESSONS, UNITS } from '../../core/studio/content';
import { neededFor } from '../../core/studio/band';
import { DRILLS } from '../../core/studio/drills';
import { PLAYS } from '../../core/studio/plays';
import { streak } from '../../core/studio/progress';
import { reviewDone, reviewPlan } from '../../core/studio/review';
import { BandHome } from '../../features/learn/BandPath';
import { CraftHero, CraftPath, CraftWays } from '../../features/learn/CraftPath';
import { Step } from '../../features/learn/Step';
import { LearnPage } from '../../features/learn/parts';
import { useSettings } from '../../store/settings';
import { useStudio } from '../../store/studio';
import { Button, cardStyle, Chip, Group, Icon, IconButton, ListItem, Segmented } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';

const TRACKS = ['music', 'songwriting', 'band'] as const;
type Track = (typeof TRACKS)[number];
/** the track you were on, while the app stays open */
let last: Track = 'music';

export default function Learn() {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const go = (to: string) => router.push(to as never);
  const { track: want } = useLocalSearchParams<{ track?: string }>();
  const [track, setTrack] = useState<Track>(TRACKS.find((x) => x === want) ?? last);
  last = track;
  const plays = useSettings((x) => x.plays);
  const setSettings = useSettings((x) => x.set);
  const mine = plays ? neededFor(plays) : null;
  const lessons = mine?.music ?? LESSONS;
  const done = lessons.filter((l) => s.done[l.id]).length;
  const next = lessons.find((l) => !s.done[l.id]) ?? lessons[0];
  const plan = reviewPlan(s).keys.length;
  const days = streak(s.days);
  return (
    <LearnPage title="Learn" testID="learn-page" right={<IconButton icon="search" label="Search lessons, terms and everything you've written" onPress={() => go('/search')} testID="learn-search" />}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }} accessibilityLabel="Show lessons for" testID="learn-plays">
        <Chip label="All" selected={!plays} onPress={() => setSettings({ plays: null })} testID="plays-all" />
        {PLAYS.map(([p, name]) => (
          <Chip key={p} label={name} selected={plays === p} onPress={() => setSettings({ plays: plays === p ? null : p })} testID={`plays-${p}`} />
        ))}
      </View>
      <Segmented
        value={track}
        onChange={setTrack}
        options={[
          { value: 'music', label: 'Music' },
          { value: 'songwriting', label: 'Songwriting' },
          { value: 'band', label: 'BAND' },
        ]}
        testID="learn-tracks"
      />
      {track === 'band' ? (
        <Rise key="band">
          <BandHome plays={plays} />
        </Rise>
      ) : track === 'songwriting' ? (
        <Rise key="craft">
          <CraftHero from={mine?.craft} />
          {mine && <CraftPath from={mine.craft} />}
          <CraftWays />
        </Rise>
      ) : (
        <Rise key="music">
          {/* the one big thing: what to do next */}
      <View style={{ marginTop: space.xxl, gap: space.md }}>
        <Text style={[{ color: t.text, letterSpacing: -0.5 }, displayText(t, 46), { lineHeight: 50 }]} accessibilityRole="header">
          {done === lessons.length ? (mine ? 'All done for your part' : 'Every lesson done') : next.t}
        </Text>
        <Text style={{ color: t.textDim, fontSize: 18, lineHeight: 26 }}>{done === lessons.length ? 'Read any of them again, or keep your ear sharp.' : next.sum}</Text>
        <Button kind="primary" icon="play" title={done === lessons.length ? 'Read again' : done ? 'Continue' : 'Start'} onPress={() => go(`/learn/lesson/${next.id}`)} style={{ alignSelf: 'flex-start', minHeight: 56, paddingHorizontal: space.xxl }} testID="learn-continue" />
      </View>
      <View style={{ gap: space.sm, marginTop: space.lg }}>
        <Fill value={done / lessons.length} color={t.accent} track={alpha(t.text, 0.12)} height={4} />
        <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>
          {done} of {lessons.length} lessons finished{days > 1 ? ` · ${days} days of practice in a row` : ''}
        </Text>
      </View>

        </Rise>
      )}

      <Pressable onPress={() => go('/learn/review')} accessibilityRole="button" testID="learn-review" style={[cardStyle(t, { padded: true }), { flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.lg, borderRadius: t.r.xl }]}>
        <Icon name="refresh" size={26} color={t.accent} />
        <View style={{ flex: 1 }}>
          <Text style={[{ color: t.text }, displayText(t, 21)]}>Daily review</Text>
          <Text style={{ color: t.textDim, fontSize: font.small + 1, lineHeight: 20 }}>{reviewDone(s) ? 'Done for today' : plan ? `${plan} question${plan === 1 ? '' : 's'}, a few minutes` : 'Starts after your first lesson quiz or ear training round'}</Text>
        </View>
        <Icon name="chevron-forward" size={20} color={t.textDim} />
      </Pressable>

      {track === 'music' && (
        <>
      <Text style={[{ color: t.text, marginTop: space.xl }, displayText(t, 30)]} accessibilityRole="header">
        Ear training
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        {(mine?.ear ?? DRILLS).map((d) => (
          <Chip key={d.id} label={d.name} onPress={() => go(`/learn/ear?drill=${d.id}`)} testID={`learn-ear-${d.id}`} />
        ))}
      </View>

      {UNITS.map(([name, about], u) => lessons.some((l) => l.u === u) && (
        <View key={name} style={{ marginTop: space.xl }}>
          <Text style={[{ color: t.text }, displayText(t, 30)]} accessibilityRole="header">
            {name}
          </Text>
          <Text style={{ color: t.textDim, fontSize: font.body, marginBottom: space.md }}>{about}</Text>
          {lessons.filter((l) => l.u === u).map((l, i, all) => (
            <Step key={l.id} title={l.t} sub={`${l.mins} min · ${l.sum}`} state={s.done[l.id] ? 'done' : l.id === next.id ? 'next' : 'later'} last={i === all.length - 1} onPress={() => go(`/learn/lesson/${l.id}`)} testID={`lesson-${l.id}`} />
          ))}
        </View>
      ))}
        </>
      )}

      <Text style={[{ color: t.text, marginTop: space.xl }, displayText(t, 30)]} accessibilityRole="header">
        More
      </Text>
      <Group style={{ marginTop: 0 }}>
        <ListItem icon="timer-outline" title="Vanishing click" subtitle="The click goes silent. Find out if you keep time without it" onPress={() => go('/learn/click')} testID="learn-click" />
        <ListItem icon="school-outline" title="Study shelf" subtitle="Paste a song you admire and see how it is built" onPress={() => go('/study')} testID="learn-study" />
        <ListItem icon="book-outline" title="Glossary" subtitle="Every term in plain words" onPress={() => go('/learn/glossary')} testID="learn-glossary" />
        <ListItem icon="bulb-outline" title="Tips" subtitle="For practice, writing and listening" onPress={() => go('/learn/tips')} testID="learn-tips" />
        <ListItem icon="stats-chart-outline" title="Your progress" subtitle="Practice, accuracy and writing in one place" onPress={() => go('/progress')} testID="learn-progress" />
      </Group>
    </LearnPage>
  );
}
