/** Ear training and reading: nine exercises, ten questions a round. */
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { stopPhrase } from '../../audio/live';
import { drillById, DRILLS, makeQuestion, questionPhrase, questionStaff, type Direction, type DrillItem, type Question } from '../../core/studio/drills';
import type { Asked } from '../../core/studio/plan';
import { tally } from '../../core/studio/progress';
import { countToday, missEar } from '../../core/studio/review';
import { T, type Spelled } from '../../core/studio/theory';
import { EarQuestion } from '../../features/learn/EarQuestion';
import { Dots, hear, LearnPage, Rich } from '../../features/learn/parts';
import { usePianoExercise } from '../../features/learn/usePianoExercise';
import { usePiano } from '../../features/piano/store';
import { Staff } from '../../features/studio/Staff';
import { useStudio } from '../../store/studio';
import { Button, Chip, Row, SectionTitle } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';

const ROUND = 10;
const DIRS: { value: Direction; label: string }[] = [
  { value: 'up', label: 'Going up' },
  { value: 'down', label: 'Going down' },
  { value: 'both', label: 'Together' },
  { value: 'mix', label: 'Mixed' },
];
/** lately asked per exercise, kept between rounds */
const asked: Record<string, Asked[]> = {};

export default function Ear() {
  const t = useTheme();
  const { drill: want } = useLocalSearchParams<{ drill?: string }>();
  const { s, edit } = useStudio();
  const d = drillById(want ?? s.ear.drill);
  const level = Math.min(s.ear.level[d.id] ?? 0, d.levels.length - 1);
  const [state, setState] = useState<'idle' | 'ask' | 'end'>('idle');
  const [q, setQ] = useState<Question | null>(null);
  const [mine, setMine] = useState<DrillItem | null>(null);
  const [res, setRes] = useState<boolean[]>([]);
  const [miss, setMiss] = useState<string[]>([]);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const hist = (asked[d.id] ??= []);

  const reset = () => {
    stopPhrase();
    setState('idle');
    setQ(null);
    setMine(null);
    setRes([]);
    setMiss([]);
  };
  useEffect(() => {
    reset();
    edit((x) => void (x.ear.drill = d.id));
  }, [d.id]);

  const ask = () => {
    setMine(null);
    setQ(makeQuestion(d.id, level, { stats: s.stats[d.id], hist, dir: s.ear.dir }));
    setState('ask');
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const start = () => {
    setRes([]);
    setMiss([]);
    ask();
  };
  const next = () => (res.length >= ROUND ? setState('end') : ask());
  const record = (item: string, ok: boolean, took?: DrillItem) => {
    hist.push({ id: q!.it.id, ok, took: took?.id });
    if (hist.length > 30) hist.shift();
    setRes((r) => [...r, ok]);
    edit((x) => {
      tally(x, d.id, item, ok);
      countToday(x);
      if (!ok && q!.it.label && !d.custom) missEar(x, d.id, q!.it.id, level);
    });
  };
  const answer = (it: DrillItem) => {
    if (mine || !q) return;
    const ok = it.id === q.it.id;
    setMine(it);
    record(d.custom === 'rhythm' ? `level${level + 1}` : q.it.id, ok, ok ? undefined : it);
    if (!ok && q.it.label) setMiss((m) => [...m, `${q.it.label} (you chose ${it.label})`]);
    if (d.paper) hear(questionPhrase(q));
    else if (ok && d.walk) hear(d.walk(q.it, q.c));
  };
  const setLevel = (l: number) => {
    edit((x) => void (x.ear.level[d.id] = l));
    reset();
  };
  const right = res.filter(Boolean).length;
  const told = d.custom === 'melody' ? res.length > 0 && mine !== null : mine !== null;

  return (
    <LearnPage title="Ear training" testID="ear-page" scroll={scroll}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl }} contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.xs }}>
        {DRILLS.map((x) => (
          <Chip key={x.id} label={x.name} selected={x.id === d.id} onPress={() => router.setParams({ drill: x.id })} testID={`drill-${x.id}`} />
        ))}
      </ScrollView>
      {state === 'idle' && (
        <>
          <Text style={[{ color: t.text }, displayText(t, 32)]} accessibilityRole="header">
            {d.name}
          </Text>
          <Text style={{ color: t.text, fontSize: 18 }}>{d.ask}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {d.levels.map((n, i) => (
              <Chip key={n} label={`${i + 1}. ${n}`} selected={i === level} onPress={() => setLevel(i)} testID={`level-${i + 1}`} />
            ))}
          </View>
          {d.id === 'intervals' && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
              {DIRS.map((x) => (
                <Chip key={x.value} label={x.label} selected={s.ear.dir === x.value} onPress={() => edit((y) => void (y.ear.dir = x.value))} testID={`dir-${x.value}`} />
              ))}
            </View>
          )}
          <Button kind="primary" icon="play" title="Start a round of ten" onPress={start} style={{ minHeight: 56, marginTop: space.sm }} testID="ear-start" />
          <SectionTitle>{d.paper ? 'How to read them' : 'How to listen'}</SectionTitle>
          <Rich html={d.how} />
          <Accuracy drill={d.id} />
        </>
      )}
      {state === 'ask' && q && (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <Dots total={ROUND} res={res} />
            <Button compact kind="ghost" title="Stop" onPress={reset} testID="ear-stop" />
          </Row>
          <Text style={[{ color: t.text }, displayText(t, 26)]} accessibilityRole="header" testID="ear-title">
            {told ? (d.custom === 'melody' ? (res[res.length - 1] ? 'Perfect echo' : 'Got there') : res[res.length - 1] ? 'Right' : 'Not quite') : d.ask}
          </Text>
          {d.custom === 'melody' ? (
            <Echo
              key={res.length - (told ? 1 : 0)}
              q={q}
              onDone={(ok) => {
                setMine(q.it);
                record(`level${level + 1}`, ok);
              }}
            />
          ) : (
            <EarQuestion q={q} mine={mine} onAnswer={answer} />
          )}
          {told && <Button kind="primary" title={res.length >= ROUND ? 'See results' : 'Next'} onPress={next} testID="ear-next" />}
        </>
      )}
      {state === 'end' && (
        <View style={{ gap: space.md }} testID="ear-end">
          <Dots total={ROUND} res={res} />
          <Text style={[{ color: t.text }, displayText(t, 34)]} accessibilityRole="header">
            {right} out of {ROUND}
          </Text>
          <Text style={{ color: t.text, fontSize: 18, lineHeight: 27 }}>
            {right >= 9
              ? level < d.levels.length - 1
                ? `Ready for level ${level + 2}: ${d.levels[level + 1].toLowerCase()}.`
                : 'Top level, and you own it.'
              : miss.length
                ? `Worth another listen: ${[...new Set(miss)].join(', ')}. These come back sooner next time.`
                : 'Good work. One more round will help it stick.'}
          </Text>
          <Row style={{ flexWrap: 'wrap' }}>
            <Button kind="primary" title="Another round" onPress={start} testID="ear-more" />
            {right >= 8 && level < d.levels.length - 1 && <Button title="Go to the next level" onPress={() => setLevel(level + 1)} testID="ear-up" />}
          </Row>
          <Accuracy drill={d.id} />
        </View>
      )}
    </LearnPage>
  );
}

function Accuracy({ drill }: { drill: string }) {
  const t = useTheme();
  const stats = useStudio((x) => x.s.stats[drill]);
  const d = drillById(drill);
  const rows = useMemo(() => {
    const all = d.items ? d.levels.flatMap((_, l) => d.items!(l)) : d.levels.map((n, i) => ({ id: `level${i + 1}`, label: n }));
    return [...new Map(all.map((i) => [i.id, i])).values()].filter((i) => stats?.[i.id]?.[1]).map((i) => ({ label: i.label, p: Math.round((100 * stats![i.id][0]) / stats![i.id][1]) }));
  }, [drill, stats]);
  return (
    <View style={{ gap: 6 }}>
      <SectionTitle>Your accuracy</SectionTitle>
      {rows.length === 0 && <Text style={{ color: t.textDim, fontSize: font.body }}>Answer a few questions and your strong and weak spots show up here. Weak ones come back sooner.</Text>}
      {rows.map((r) => (
        <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Text style={{ color: t.text, flex: 1, fontSize: font.body }}>{r.label}</Text>
          <View style={{ width: 120, height: 8, borderRadius: 4, backgroundColor: t.surface2, overflow: 'hidden' }}>
            <View style={{ width: `${r.p}%`, height: 8, backgroundColor: r.p < 60 ? t.danger : t.ok }} />
          </View>
          <Text style={{ color: t.textDim, width: 44, textAlign: 'right' }}>{r.p}%</Text>
        </View>
      ))}
    </View>
  );
}

/** Echo a melody: play back what you hear, with more help at every wrong try. */
function Echo({ q, onDone }: { q: Question; onDone: (perfect: boolean) => void }) {
  const t = useTheme();
  const notes = q.notes as Spelled[];
  const [got, setGot] = useState(0);
  const [bad, setBad] = useState<number | null>(null);
  const tries = useRef(0);
  const errors = useRef(0);
  const over = got === notes.length;
  const first = T.midi(notes[0]);
  useEffect(() => hear(questionPhrase(q)), [q]);
  useEffect(() => {
    if (!got) usePiano.setState({ glow: [first] });
  }, [got]);
  usePianoExercise(
    true,
    (m) => {
      if (over) return;
      if (m % 12 === T.pc(notes[got])) {
        tries.current = 0;
        setBad(null);
        setGot(got + 1);
        if (got + 1 === notes.length) onDone(errors.current === 0);
      } else {
        tries.current++;
        errors.current++;
        setBad(m);
      }
    },
    Math.min(first, 60)
  );
  const step = (n: Spelled) => n.o * 7 + n.l;
  const hint = () => {
    if (!got) return 'Start on the lit key.';
    const a = notes[got - 1];
    const b = notes[got];
    const up = T.midi(b) > T.midi(a) ? 'up' : 'down';
    const was = `${T.name(T.fromMidi(bad!))} isn’t it.`;
    const n = Math.abs(step(b) - step(a));
    return tries.current < 2 ? `${was} From ${T.name(a)}, does the tune go up or down? Sing it, then try again.` : tries.current < 3 ? `${was} From ${T.name(a)} the tune goes ${up}.` : `${was} It goes ${up} by ${n === 1 ? 'one scale step' : `${n} scale steps`}. The next note is ${T.name(b)}.`;
  };
  const staff = { ...questionStaff(q), items: notes.map((n, i) => (i < got ? { n, d: 'q' } : { r: 1, d: 'q' })), title: 'The melody so far' };
  return (
    <View style={{ gap: space.md }}>
      <Button icon="volume-high-outline" title="Hear it again" onPress={() => hear(questionPhrase(q))} style={{ alignSelf: 'flex-start' }} testID="ear-again" />
      <Staff opts={staff} height={120} testID="ear-staff" />
      <Text style={{ color: t.text, fontSize: 17 }} accessibilityLiveRegion="polite" testID="echo-msg">
        {over ? (errors.current ? `${errors.current} wrong ${errors.current > 1 ? 'turns' : 'turn'} on the way. Listen once more and trace it on the staff.` : 'Every note first time.') : bad !== null ? hint() : got ? `${got} of ${notes.length} notes.` : 'Play it back. Start on the lit key.'}
      </Text>
    </View>
  );
}
