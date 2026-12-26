/** A songwriting lesson: the idea, what it covers, a song to go and listen to, a drill in your own songs, and a quick check. */
import { Linking, Text, View } from 'react-native';
import { router } from 'expo-router';
import { LESSONS } from '../../core/studio/content';
import { craftFull, craftGate, LEVELS, nextCraft, SONGCRAFT, TOOL_LABEL, type CraftLesson } from '../../core/studio/songcraft';
import { useStudio } from '../../store/studio';
import { Button, cardStyle, Icon, IconButton, Row, ToggleRow } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { Capstone } from './Capstone';
import { LessonCheck } from './LessonCheck';
import { openTool } from './openTool';
import { LearnPage, Rich } from './parts';

const visit = (id: string) => router.push(`/learn/lesson/${id}` as never);

export function CraftLessonPage({ L }: { L: CraftLesson }) {
  const t = useTheme();
  const s = useStudio((x) => x.s);
  const edit = useStudio((x) => x.edit);
  const gate = craftGate(s, L);
  const next = SONGCRAFT[SONGCRAFT.indexOf(L) + 1];
  const H = ({ children }: { children: string }) => (
    <Text style={[{ color: t.text, marginTop: space.xl }, displayText(t, 25)]} accessibilityRole="header">
      {children}
    </Text>
  );
  const top = (
    <>
      <Text style={{ color: t.accent, fontSize: font.body, fontWeight: '700' }}>{L.no}</Text>
      <Text style={[{ color: t.text }, displayText(t, 40), { lineHeight: 45 }]} accessibilityRole="header" testID="lesson-title">
        {L.t}
      </Text>
      <Rich html={L.sum} style={{ fontSize: 20, lineHeight: 30 }} />
    </>
  );
  if (!gate.open) {
    const to = nextCraft(s)!;
    return (
      <LearnPage title={LEVELS[L.u][0]} testID="lesson-page" home="/learn?track=songwriting">
        {top}
        <View style={[cardStyle(t, { padded: true }), { gap: space.md, padding: space.lg, borderRadius: t.r.xl, marginTop: space.lg }]} testID="lesson-locked">
          <Row style={{ gap: space.md }}>
            <Icon name="lock-closed" size={22} color={t.accent} />
            <Text style={{ color: t.text, fontSize: 17, lineHeight: 25, flex: 1 }}>{gate.why}</Text>
          </Row>
          <Button kind="primary" icon="arrow-forward" title={`Go to ${to.no}`} onPress={() => visit(to.id)} style={{ alignSelf: 'flex-start' }} testID="locked-go" />
        </View>
      </LearnPage>
    );
  }
  const did = !!s.drills[L.id];
  const nextOpen = next && craftGate(s, next).open;
  return (
    <LearnPage title={LEVELS[L.u][0]} testID="lesson-page" home="/learn?track=songwriting">
      {top}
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
          <View key={topic} style={{ gap: 3 }}>
            <Text style={[{ color: t.text }, displayText(t, 19)]}>{topic}</Text>
            <Rich html={what} style={{ color: t.textDim }} />
          </View>
        ))}
      </View>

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
        {!L.finish && (
          <ToggleRow
            flush
            label="I did this"
            hint={L.project ? (L.u < LEVELS.length - 1 ? `This and the quiz open ${LEVELS[L.u + 1][0]}` : undefined) : undefined}
            value={did}
            onChange={(v) => edit((x) => void (v ? (x.drills[L.id] = 1) : delete x.drills[L.id]))}
            testID="drill-done"
          />
        )}
      </View>

      {L.finish === 'capstone' && <Capstone L={L} />}
      {L.finish === 'autopsy' && s.done[L.id] && <Text style={[{ color: t.text }, displayText(t, 24)]} testID="lesson-result">Your autopsy is full and the top change is recorded. This lesson is finished.</Text>}
      {!L.finish && (s.done[L.id] ? <Text style={{ color: t.textDim, fontSize: font.body, marginTop: space.lg }} testID="lesson-passed">You passed this quiz. Take it again any time.</Text> : null)}
      {!L.finish && <LessonCheck L={L} />}

      {next && (
        <View style={{ marginTop: space.lg, gap: space.sm }}>
          <Button kind={craftFull(s, L) ? 'primary' : 'plain'} icon="arrow-forward" title={`Next: ${next.t}`} disabled={!nextOpen} onPress={() => router.replace(`/learn/lesson/${next.id}` as never)} style={{ alignSelf: 'flex-start' }} testID="lesson-next" />
          {!nextOpen && <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>{craftGate(s, next).why}</Text>}
        </View>
      )}
    </LearnPage>
  );
}
