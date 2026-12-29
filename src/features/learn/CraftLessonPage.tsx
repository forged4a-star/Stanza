/** A songwriting lesson: the idea, what it covers, a song to go and listen to, a drill in your own songs, and a quick check. */
import { useRef, type ComponentRef } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { LESSONS } from '../../core/studio/content';
import { craftFull, LEVELS, SONGCRAFT, TOOL_LABEL, type CraftLesson, type Source } from '../../core/studio/songcraft';
import { drillsOf, mixOf } from '../../core/mix/lessons';
import { useStudio } from '../../store/studio';
import { Button, cardStyle, IconButton, Row, ToggleRow } from '../../ui/kit';
import { Pressable } from '../../ui/motion';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { Capstone } from './Capstone';
import { LessonCheck } from './LessonCheck';
import { useSpots } from './useSpots';
import { openTool } from './openTool';
import { LearnPage, Rich } from './parts';

const visit = (id: string) => router.push(`/learn/lesson/${id}` as never);

export function CraftLessonPage({ L, at }: { L: CraftLesson; at?: string }) {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const edit = useStudio((x) => x.edit);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { mark, see } = useSpots(scroll, at);
  const mix = mixOf(L.id);
  const next = SONGCRAFT[SONGCRAFT.indexOf(L) + 1];
  const H = ({ children }: { children: string }) => (
    <Text style={[{ color: t.text, marginTop: space.xl }, displayText(t, 25)]} accessibilityRole="header">
      {children}
    </Text>
  );
  const did = !!s.drills[L.id];
  return (
    <LearnPage title={LEVELS[L.u][0]} testID="lesson-page" home="/learn?track=songwriting" scroll={scroll}>
      <Text style={{ color: t.accent, fontSize: font.body, fontWeight: '700' }}>{L.no}</Text>
      <Text style={[{ color: t.text }, displayText(t, 40), { lineHeight: 45 }]} accessibilityRole="header" testID="lesson-title">
        {L.t}
      </Text>
      <Rich html={L.sum} style={{ fontSize: 20, lineHeight: 30 }} />
      {(L.pre || L.chords) && (
        <Row style={{ flexWrap: 'wrap' }}>
          <Text style={{ color: t.textDim, fontSize: font.body }}>Builds on</Text>
          {L.pre?.map((p) => {
            const l = SONGCRAFT.find((x) => x.id === p)!;
            return <Button key={p} compact title={`${l.no} ${l.t.replace(/^Autopsy: /, '')}`} onPress={() => visit(p)} />;
          })}
          {L.chords?.map((c) => <Button key={c} compact icon="musical-notes-outline" title={LESSONS.find((l) => l.id === c)!.t} onPress={() => visit(c)} />)}
        </Row>
      )}

      <View style={{ gap: space.lg, marginTop: space.lg }} testID="lesson-covers">
        {L.covers.map(([topic, what]) => (
          <View key={topic} style={{ gap: 3 }} {...mark(topic)}>
            <Text style={[{ color: t.text }, displayText(t, 19)]}>{topic}</Text>
            <Rich html={what} style={{ color: t.textDim }} />
            {L.sources?.filter((x) => x.for === topic).map((x) => <SourceLine key={x.url} x={x} />)}
          </View>
        ))}
      </View>

      {!L.finish && L.covers.some(([x]) => !L.sources?.some((y) => y.for === x)) && (
        <Text style={{ color: t.textDim, fontSize: font.small + 1, lineHeight: 20, marginTop: space.md }} testID="lesson-unsourced">
          {L.sources ? 'Anything without a source under it is what a word means, or something to try and judge by ear.' : 'No sources here. It’s what words mean, and things to try and judge by ear.'}
        </Text>
      )}

      {L.listen.length > 0 && <H>Listen</H>}
      {L.listen.map(([who, song, what]) => (
        <View key={song} style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }} testID="lesson-listen">
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[{ color: t.text }, displayText(t, 21)]}>{song}</Text>
            <Rich html={who} style={{ color: t.accent, fontSize: font.body, lineHeight: 22 }} />
            <Rich html={what} />
          </View>
          <IconButton
            icon="open-outline"
            label={`Find ${song} on YouTube`}
            onPress={() => void Linking.openURL(`https://www.youtube.com/results?search_query=${encodeURIComponent(`${who.replace('&amp;', '&')} ${song.replace(' (album)', '')}`)}`)}
          />
        </View>
      ))}
      {L.steps && (
        <View style={{ gap: space.md }} testID="lesson-steps">
          {L.steps.map((x, i) => (
            <View key={x} style={{ flexDirection: 'row', gap: space.md }}>
              <Text style={{ color: t.accent, fontWeight: '700', fontSize: 17, lineHeight: 26, minWidth: 18 }}>{i + 1}</Text>
              <Rich html={x} style={{ flex: 1 }} />
            </View>
          ))}
        </View>
      )}

      {mix && <MakeIt lesson={L.id} />}
      {/* always here: a level's project is finished with the switch on this card */}
        <View style={[cardStyle(t, { padded: true, accentEdge: t.accent }), { gap: space.md, padding: space.lg, borderRadius: t.r.xl, marginTop: space.xl }]} testID="lesson-drill">
          <Text style={[{ color: t.text }, displayText(t, 25)]} accessibilityRole="header">
            {L.project ? 'Project' : 'Drill'}
          </Text>
          <Rich html={L.drill} />
          <Row style={{ flexWrap: 'wrap', gap: space.sm }}>
            {L.tools.map((x, i) => (
              <Button key={x} compact kind={i ? 'plain' : 'primary'} title={TOOL_LABEL[x]} onPress={() => void openTool(x)} testID={`drill-${x}`} />
            ))}
          </Row>
          {!mix && drillsOf(L.id).map((d) => (
            <Pressable key={d.id} onPress={() => router.push(`/learn/practice/${d.id}` as never)} style={{ minHeight: 48, justifyContent: 'center' }} accessibilityRole="button" testID={`make-${d.id}`}>
              <Text style={{ color: t.text, fontSize: 17 }}>{`Or a quick one: ${d.title.toLowerCase()}, ${d.mins} minutes`}</Text>
            </Pressable>
          ))}
          {!L.finish && (
            <ToggleRow
              flush
              label="I did this"
              hint={L.project ? 'This and the quiz finish the level' : undefined}
              value={did}
              onChange={(v) => edit((x) => void (v ? (x.drills[L.id] = 1) : delete x.drills[L.id]))}
              testID="drill-done"
            />
          )}
        </View>

      {L.finish === 'capstone' && <Capstone L={L} />}
      {L.finish === 'autopsy' && s.done[L.id] && <Text style={[{ color: t.text }, displayText(t, 24)]} testID="lesson-result">Your autopsy is full and the top change is recorded. This lesson is finished.</Text>}
      {!L.finish && (s.done[L.id] ? <Text style={{ color: t.textDim, fontSize: font.body, marginTop: space.lg }} testID="lesson-passed">You passed this quiz. Take it again any time.</Text> : null)}
      {!L.finish && <LessonCheck L={L} onSee={see} />}

      {next && (
        <View style={{ marginTop: space.lg, gap: space.sm }}>
          <Button kind={craftFull(s, L) ? 'primary' : 'plain'} icon="arrow-forward" title={`Next: ${next.t}`} onPress={() => router.replace(`/learn/lesson/${next.id}` as never)} style={{ alignSelf: 'flex-start' }} testID="lesson-next" />
        </View>
      )}
    </LearnPage>
  );
}

/** Where a passage comes from, and how sure that makes it. */
function SourceLine({ x }: { x: Source }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => void Linking.openURL(x.url)} style={{ minHeight: 44, justifyContent: 'center' }} accessibilityRole="link" accessibilityLabel={`${x.label}. ${x.title}, ${x.who}. Opens the source.`} testID="lesson-source">
      <Text style={{ color: t.textDim, fontSize: font.small + 1, lineHeight: 20 }}>
        <Text style={{ color: t.accent, fontWeight: '700' }}>{x.label}</Text>
        {`  ${x.title}. ${x.who}`}
      </Text>
    </Pressable>
  );
}

/** From reading to making: the drills for this lesson, and a song written with it. */
function MakeIt({ lesson }: { lesson: string }) {
  const t = useTheme();
  const go = (to: string) => router.push(to as never);
  return (
    <View style={{ marginTop: space.xl, gap: space.sm }} testID="lesson-make">
      <Text style={[{ color: t.text }, displayText(t, 25)]} accessibilityRole="header">
        Now make something
      </Text>
      {drillsOf(lesson).map((d) => (
        <Pressable key={d.id} onPress={() => go(`/learn/practice/${d.id}`)} style={{ minHeight: 56, justifyContent: 'center' }} accessibilityRole="button" testID={`make-${d.id}`}>
          <Text style={{ color: t.text, fontSize: 18 }}>{d.title}</Text>
          <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>{d.mins} minutes</Text>
        </Pressable>
      ))}
      <Button kind="primary" title="Write a song with it" onPress={() => go(`/mix/${lesson}`)} style={{ alignSelf: 'flex-start', marginTop: space.sm }} testID="make-mix" />
    </View>
  );
}
