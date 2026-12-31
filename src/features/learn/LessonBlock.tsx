/** One block of a lesson: words, an example to hear, a table, or something to play. */
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Pressable } from '../../ui/motion';
import { router } from 'expo-router';
import { linkTo, plain, type Block, type Quiz } from '../../core/studio/content';
import { parseLine, phraseOf, staffPhrase } from '../../core/studio/phrase';
import { parseKey } from '../../core/music/theory';
import { TOOL_LABEL } from '../../core/studio/songcraft';
import { T, type Spelled } from '../../core/studio/theory';
import { Button, cardStyle, Icon, Row } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { CircleOfFifths } from '../chords/CircleOfFifths';
import { PianoKeys } from '../chords/ChordDiagram';
import { Staff } from '../studio/Staff';
import { ArpeggioRow, Clip, hearExample } from './Clip';
import { hear, Rich } from './parts';
import { QuizCard } from './QuizCard';
import { ListenRow } from './ListenRow';
import { openTool } from './openTool';
import { Uses } from './Places';
import { GrooveView, TabView } from './TabView';
import { usePianoExercise } from './usePianoExercise';

export function LessonBlock({ b, id, onMiss, onSee }: { b: Block; id: string; onMiss: (q: Quiz) => void; onSee: (h: string) => void }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const wide = Math.min(width, 720) - space.xl * 2;
  const [hit, setHit] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [key, setKey] = useState('C');
  const staff = useMemo(() => (typeof b === 'object' && 'st' in b ? { clef: b.clef, key: b.key, time: b.time, items: parseLine(b.st), title: b.cap ? plain(b.cap) : 'Example' } : null), [b]);
  const H = ({ children }: { children: string }) => (
    <Text style={[{ color: t.text }, displayText(t, 19)]} accessibilityRole="header">
      {children}
    </Text>
  );
  const cap = (c?: string) => (c ? <Rich html={c} style={{ color: t.textDim, fontSize: 15, lineHeight: 22 }} /> : null);
  const steps = (list: string[]) =>
    list.map((s, i) => (
      <View key={i} style={{ flexDirection: 'row', gap: space.md }}>
        <Text style={{ color: t.accent, fontWeight: '700', fontSize: 17, lineHeight: 26, minWidth: 18 }}>{i + 1}</Text>
        <Rich html={s} style={{ flex: 1 }} />
      </View>
    ));

  if (typeof b === 'string') return <Rich html={b} />;
  if ('h' in b)
    return (
      <Text style={[{ color: t.text, marginTop: space.lg }, displayText(t, 25)]} accessibilityRole="header">
        {b.h}
      </Text>
    );
  if ('words' in b)
    return (
      <View style={[cardStyle(t, { padded: true }), { gap: space.sm }]}>
        <H>Words you’ll meet</H>
        {b.words.map(([w, d]) => (
          <Rich key={w} html={`<b>${w}</b>: ${d}`} />
        ))}
      </View>
    );
  if ('ex' in b)
    return (
      <View style={[cardStyle(t, { padded: true }), { gap: space.md }]}>
        <H>Worked example</H>
        <Rich html={b.ex.q} style={{ fontWeight: '700' }} />
        {steps(b.ex.steps)}
        <Rich html={`<b>Answer:</b> ${b.ex.a}`} />
        {b.ex.hear && <Clip clip={b.ex.hear} />}
        {b.ex.hear?.[1].includes('+') && <ArpeggioRow />}
      </View>
    );
  if ('slip' in b)
    return (
      <View style={[cardStyle(t, { padded: true, accentEdge: t.warn }), { gap: 4 }]}>
        <H>Common mistake</H>
        <Rich html={`<b>${b.slip[0]}</b> ${b.slip[1]}`} />
      </View>
    );
  if ('recap' in b)
    return (
      <View style={{ gap: space.sm, marginTop: space.md }}>
        <Text style={[{ color: t.text }, displayText(t, 25)]} accessibilityRole="header">
          In short
        </Text>
        {b.recap.map((s, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: space.md }}>
            <Icon name="checkmark" size={20} color={t.accent} />
            <Rich html={s} style={{ flex: 1 }} />
          </View>
        ))}
      </View>
    );
  if ('check' in b)
    return (
      <View style={cardStyle(t, { padded: true })}>
        <QuizCard
          q={b.check}
          lead="Quick question"
          picked={picked}
          onPick={(i) => {
            setPicked(i);
            if (i !== b.check[2]) onMiss(b.check);
          }}
          onSee={onSee}
          testID={`check-${id}`}
        />
      </View>
    );
  if ('tip' in b)
    return (
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Icon name="bulb-outline" size={22} color={t.accent} />
        <Rich html={b.tip} style={{ flex: 1, color: t.textDim }} />
      </View>
    );
  if ('steps' in b) return <View style={{ gap: space.sm }}>{steps(b.steps)}</View>;
  if ('table' in b) {
    const [head, ...rows] = b.table;
    const stack = head.length > 3 && wide < 560;
    return stack ? (
      <View style={{ gap: space.sm }}>
        {rows.map((r, i) => (
          <View key={i} style={[cardStyle(t, { padded: true }), { gap: 2 }]}>
            {r.map((c, j) => (
              <Rich key={j} html={j ? `<b>${head[j]}:</b> ${c}` : `<b>${c}</b>`} style={{ fontSize: 16 }} />
            ))}
          </View>
        ))}
      </View>
    ) : (
      <View style={cardStyle(t, { padded: true })}>
        {[head, ...rows].map((r, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: space.sm, paddingVertical: 8, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: t.border }}>
            {r.map((c, j) => (
              <Rich key={j} html={i ? c : `<b>${c}</b>`} style={{ flex: 1, fontSize: 16, lineHeight: 23, color: i ? t.text : t.textDim }} />
            ))}
          </View>
        ))}
      </View>
    );
  }
  if ('go' in b)
    return (
      <Row style={{ flexWrap: 'wrap' }}>
        {b.go.map(([h, label]) => (
          <Button key={h} icon="arrow-forward" title={plain(label)} onPress={() => router.push(linkTo(h) as never)} />
        ))}
      </Row>
    );
  if ('hear' in b)
    return (
      <View style={{ gap: space.xs }}>
        <Row style={{ flexWrap: 'wrap' }}>
          {b.hear.map((h) => (
            <Clip key={h[0]} clip={h} />
          ))}
        </Row>
        {b.hear.some((h) => h[1].includes('+')) && <ArpeggioRow />}
      </View>
    );
  if ('st' in b)
    return (
      <View style={{ gap: space.xs }}>
        <Row>
          <PlayDot onPress={() => hearExample(staffPhrase(b.st, b.step, !!b.beat), setHit, !!b.beat)} />
          <Staff opts={staff!} hit={hit} height={120} maxWidth={wide - 60} onPress={(i) => hearExample(phraseOf([staff!.items[i].n as string[]]).map((e) => ({ ...e, i })), setHit)} />
        </Row>
        {b.st.includes('+') && <ArpeggioRow />}
        {cap(b.cap)}
      </View>
    );
  if ('kb' in b) {
    const root = T.parse(b.kb[0]);
    const notes = T.notesOf(root, b.kb[1].split(' '));
    const from = Math.floor(T.midi(root) / 12) * 12;
    return (
      <View style={{ gap: space.xs }}>
        <Row>
          <PlayDot onPress={() => hear(phraseOf(notes, { step: 0.36 }))} />
          <PianoKeys notes={notes.map(T.midi)} from={from} width={Math.min(wide - 60, 420)} />
        </Row>
        <Text style={{ color: t.text, fontWeight: '700', letterSpacing: 1 }}>{notes.map((n) => T.name(n)).join('  ')}</Text>
        {cap(b.cap)}
      </View>
    );
  }
  if ('circle' in b)
    return (
      <View style={{ alignItems: 'center', gap: space.xs }}>
        <CircleOfFifths
          keySig={parseKey(key)}
          size={Math.min(wide, 340)}
          selected={key}
          onTap={(c) => {
            setKey(c);
            const minor = /^[A-G][#b]?m$/.test(c);
            const root = T.parse(c.replace(/m$/, ''));
            let prev: Spelled[] | null = null;
            hear(phraseOf((minor ? ['1:min', '4:min', '5:maj', '1:min'] : ['1:maj', '4:maj', '5:maj', '1:maj']).map((x) => (prev = T.smooth(T.tokChord(root, x).root, x.split(':')[1], prev))), { step: 0.6 }));
          }}
        />
        {cap(b.cap)}
      </View>
    );
  if ('task' in b) return <PlayTask task={b.task} />;
  if ('tab' in b) return <TabView b={b} wide={wide} />;
  if ('groove' in b) return <GrooveView b={b} wide={wide} />;
  if ('uses' in b) return <Uses uses={b.uses} />;
  if ('listen' in b)
    return (
      <View style={{ gap: space.lg, marginTop: space.lg }}>
        <H>Listen</H>
        {b.listen.map(([who, song, what, source]) => (
          <ListenRow key={song} who={who} song={song} what={what} source={source} />
        ))}
      </View>
    );
  if ('try' in b)
    return (
      <View style={[cardStyle(t, { padded: true, accentEdge: t.accent }), { gap: space.md, marginTop: space.lg }]} testID="lesson-try">
        <H>Try it in your band</H>
        <Rich html={b.try} />
        {b.tools && (
          <Row style={{ flexWrap: 'wrap', gap: space.sm }}>
            {b.tools.map((x, i) => (
              <Button key={x} compact kind={i ? 'plain' : 'primary'} title={TOOL_LABEL[x]} onPress={() => void openTool(x)} testID={`drill-${x}`} />
            ))}
          </Row>
        )}
      </View>
    );
  return null;
}

function PlayDot({ onPress }: { onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Play this example" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="play" size={20} color={t.accentText} />
    </Pressable>
  );
}

/** "Play C E G": the piano listens until it is right. */
function PlayTask({ task }: { task: { ask: string; seq?: string; set?: string } }) {
  const t = useTheme();
  const names = (task.seq ?? task.set!).split(' ');
  const want = names.map((n) => T.pc(T.parse(n)));
  const nice = names.map((n) => T.name(T.parse(n)));
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState('');
  const got = useRef<number[]>([]);
  usePianoExercise(
    on,
    (m) => {
      const p = m % 12;
      if (task.seq) {
        if (p === want[got.current.length]) got.current.push(p);
        else {
          const had = got.current.length;
          got.current = p === want[0] ? [p] : [];
          if (!got.current.length) return setMsg(`Not that one. You had ${had} of ${want.length}. Start again from ${nice[0]}.`);
        }
      } else if (!want.includes(p)) {
        got.current = [];
        return setMsg('That note isn’t in the chord. Start again.');
      } else if (!got.current.includes(p)) got.current.push(p);
      if (got.current.length < want.length) return setMsg(`Good. ${got.current.length} of ${want.length}.`);
      got.current = [];
      setMsg(`That’s it: ${nice.join(' ')}.`);
      if (task.set)
        setTimeout(() => {
          const ms: number[] = [];
          for (const w of want) {
            let v = (ms[ms.length - 1] ?? 59) + 1;
            while (v % 12 !== w) v++;
            ms.push(v);
          }
          hear(phraseOf([ms]));
        }, 450);
    },
    60
  );
  return (
    <View style={[cardStyle(t, { padded: true, accentEdge: t.accent }), { gap: space.sm }]} testID="play-task">
      <Rich html={task.ask} style={{ fontWeight: '700' }} />
      <Text style={{ color: t.textDim, fontSize: font.body }} accessibilityLiveRegion="polite" testID="task-msg">
        {msg || (on ? 'Your turn: play it on the piano below.' : 'Try it on the piano.')}
      </Text>
      <Button compact icon={on ? 'close' : 'musical-notes-outline'} title={on ? 'Close the piano' : 'Open the piano'} onPress={() => setOn(!on)} style={{ alignSelf: 'flex-start' }} testID="task-open" />
    </View>
  );
}
