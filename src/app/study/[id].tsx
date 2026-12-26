/**
 * One song on the Study shelf, read four ways: an overview (notes, themes,
 * keywords, your own notes), the pressure curve with its rises and releases,
 * rhyme and form section by section, and the lyrics shaded by pressure.
 */
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Pressable } from '../../ui/motion';
import Svg, { Line, Polyline, Rect } from 'react-native-svg';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { analyzeStudy, KIND_NAME, type StudyAnalysis } from '../../core/study/analyze';
import { getDb } from '../../db/client';
import { deleteStudy, getStudy, restoreStudy, updateStudy, type Study } from '../../db/studies';
import { SaveField } from '../../features/comics/SaveField';
import { choose, toast } from '../../ui/Dialogs';
import { alpha } from '../../ui/color';
import { Chip, Empty, IconButton, Row, Segmented, cardStyle, pageStyle } from '../../ui/kit';
import { displayText, font, space, TAP, useTheme, type Theme } from '../../ui/theme';

type Tab = 'overview' | 'pressure' | 'form' | 'lyrics';
const pct = (v: number) => `${Math.round(v * 100)}%`;
const MOMENT_LABEL = { rise: 'Builds', peak: 'Peak', release: 'Lets go' } as const;

export default function StudyView() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [study, setStudy] = useState<Study | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('overview');
  const load = useCallback(async () => setStudy(await getStudy(await getDb(), id)), [id]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  const a = useMemo(() => (study ? analyzeStudy(study.text) : null), [study]);

  if (study === null)
    return (
      <View style={[pageStyle(t), { paddingTop: insets.top, justifyContent: 'center' }]} testID="study-view">
        <Empty icon="school-outline" title="This study is gone" hint="It may have been removed from the shelf." />
      </View>
    );
  if (!study || !a) return <View style={pageStyle(t)} testID="study-view" />;

  const menu = async () => {
    const pick = await choose(study.title, [
      { label: 'Edit title, artist or lyrics', value: 'edit' },
      { label: 'Remove from shelf', value: 'delete', danger: true },
    ]);
    if (pick === 'edit') router.push(`/study/edit?id=${study.id}`);
    else if (pick === 'delete') {
      await deleteStudy(await getDb(), study.id);
      toast(`Removed ${study.title}`, { label: 'Undo', run: () => void getDb().then((d) => restoreStudy(d, study.id)) });
      router.back();
    }
  };

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="study-view">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/study'))} testID="study-view-back" />
        <View style={{ flex: 1 }}>
          <Text style={[{ color: t.text }, displayText(t, 20)]} numberOfLines={1} testID="study-view-title">
            {study.title}
          </Text>
          <Text style={{ color: t.textDim, fontSize: font.small }} numberOfLines={1}>
            {[study.artist, a.structure.form, `${a.structure.lineCount} lines`].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <IconButton icon="ellipsis-horizontal" label="Study options" onPress={() => void menu()} testID="study-view-menu" />
      </Row>
      <View style={{ paddingHorizontal: space.lg }}>
        <Segmented<Tab>
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'pressure', label: 'Pressure' },
            { value: 'form', label: 'Form' },
            { value: 'lyrics', label: 'Lyrics' },
          ]}
          value={tab}
          onChange={setTab}
          testID="study-tabs"
        />
      </View>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl + insets.bottom, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
        {a.sections.length === 0 ? (
          <Empty icon="document-text-outline" title="No lyrics to read" hint="Edit this study and paste the lyrics in." />
        ) : tab === 'overview' ? (
          <Overview t={t} a={a} study={study} />
        ) : tab === 'pressure' ? (
          <Pressure t={t} a={a} />
        ) : tab === 'form' ? (
          <Form t={t} a={a} />
        ) : (
          <Lyrics t={t} a={a} />
        )}
      </ScrollView>
    </View>
  );
}

function Heading({ t, children }: { t: Theme; children: string }) {
  return <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700', marginTop: space.sm }}>{children}</Text>;
}

function Overview({ t, a, study }: { t: Theme; a: StudyAnalysis; study: Study }) {
  return (
    <>
      <View style={[cardStyle(t, { padded: true }), { gap: 6 }]} testID="study-notes">
        {a.notes.map((n) => (
          <Text key={n} style={{ color: t.text, fontSize: font.body, lineHeight: font.body * 1.4 }}>
            {n}
          </Text>
        ))}
      </View>
      <Heading t={t}>Themes, from the words used</Heading>
      {a.themes.length === 0 && <Text style={{ color: t.textFaint, fontSize: font.small }}>No theme comes up more than once.</Text>}
      {a.themes.map((th) => (
        <View key={th.id} style={{ gap: 2 }} testID={`theme-${th.id}`}>
          <Text style={{ color: t.text, fontSize: font.body, fontWeight: '600' }}>{`${th.name} · ${th.count}`}</Text>
          <Text style={{ color: t.textDim, fontSize: font.small }}>{th.words.map((w) => (w.count > 1 ? `${w.word} ×${w.count}` : w.word)).join(', ')}</Text>
        </View>
      ))}
      <Heading t={t}>Most used words</Heading>
      <Row style={{ flexWrap: 'wrap', gap: space.xs }}>
        {a.keywords.map((k) => (
          <Chip key={k.word} label={`${k.word} ${k.count}`} />
        ))}
      </Row>
      <Heading t={t}>Your notes</Heading>
      <SaveField value={study.notes} onSave={(notes) => void getDb().then((db) => updateStudy(db, study.id, { notes }))} multiline placeholder="What you want to take from this song, in your own words" testID="study-mynotes" style={{ minHeight: 90, textAlignVertical: 'top' }} />
      <Text style={{ color: t.textFaint, fontSize: font.small }}>Everything here is counted from the words on the page. It points at how the song works; it never writes lines for you.</Text>
    </>
  );
}

function Pressure({ t, a }: { t: Theme; a: StudyAnalysis }) {
  const { width } = useWindowDimensions();
  const W = Math.min(900, width) - space.lg * 2;
  const H = 120;
  const n = a.lines.length;
  const x = (i: number) => (n <= 1 ? W / 2 : 6 + (i / (n - 1)) * (W - 12));
  const y = (v: number) => 8 + (1 - v) * (H - 16);
  // a band behind each section so the curve reads against the structure
  const bands = a.sections.map((s, si) => {
    const idx = a.lines.map((l, i) => (l.section === si ? i : -1)).filter((i) => i >= 0);
    return { si, from: idx[0], to: idx[idx.length - 1] };
  });
  const colour = t.preset.spaces.songs;
  return (
    <>
      <Text style={{ color: t.textDim, fontSize: font.small }}>Pressure line by line. It rises with shorter lines, repeats, echoing words, strong words and direct pleas, and with the section's role (choruses push, outros ease).</Text>
      <View style={[cardStyle(t, { padded: false }), { height: H, overflow: 'hidden' }]} testID="pressure-curve" accessibilityLabel={`Pressure across ${n} lines`}>
        <Svg width={W} height={H}>
          {bands.map((b) => (
            <Rect key={b.si} x={x(b.from) - 3} y={0} width={Math.max(6, x(b.to) - x(b.from) + 6)} height={H} fill={b.si % 2 ? alpha(t.text, 0.04) : 'transparent'} />
          ))}
          <Line x1={0} x2={W} y1={y(0.5)} y2={y(0.5)} stroke={alpha(t.border, 0.6)} strokeWidth={1} />
          {n > 1 && <Polyline points={a.lines.map((l, i) => `${x(i)},${y(l.pressure)}`).join(' ')} fill="none" stroke={colour} strokeWidth={2} strokeLinejoin="round" />}
        </Svg>
      </View>
      <Heading t={t}>Section by section</Heading>
      {a.sections.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }} testID={`pressure-section-${i + 1}`}>
          <Text style={{ width: 110, color: t.text, fontSize: font.small }} numberOfLines={1}>
            {s.label || KIND_NAME[s.kind]}
          </Text>
          <View style={{ flex: 1, height: 10, backgroundColor: t.surface2, borderRadius: 2, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(s.pressure * 100)}%`, height: 10, backgroundColor: colour }} />
          </View>
          <Text style={{ width: 40, textAlign: 'right', color: t.textDim, fontSize: font.small }}>{pct(s.pressure)}</Text>
        </View>
      ))}
      <Heading t={t}>Rises and releases</Heading>
      {a.moments.length === 0 && <Text style={{ color: t.textFaint, fontSize: font.small }}>The pressure stays fairly level from section to section.</Text>}
      {a.moments.map((m, i) => (
        <View key={i} style={[cardStyle(t, { padded: true, accentEdge: m.kind === 'release' ? t.textFaint : colour }), { gap: 2 }]} testID={`moment-${m.kind}-${m.section + 1}`}>
          <Text style={{ color: t.text, fontSize: font.body, fontWeight: '600' }}>{`${MOMENT_LABEL[m.kind]}: ${a.sections[m.section].label || KIND_NAME[a.sections[m.section].kind]}`}</Text>
          <Text style={{ color: t.textDim, fontSize: font.small }}>{m.why.join(' · ')}</Text>
        </View>
      ))}
    </>
  );
}

function Form({ t, a }: { t: Theme; a: StudyAnalysis }) {
  return (
    <>
      <View style={[cardStyle(t, { padded: true }), { gap: 4 }]} testID="study-form">
        <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700' }}>{a.structure.form}</Text>
        <Text style={{ color: t.textDim, fontSize: font.small }}>V verse · P pre-chorus · C chorus · T post-chorus · B bridge · I intro · O outro</Text>
        {a.structure.hook && <Text style={{ color: t.textDim, fontSize: font.small }}>{`Hook: “${a.structure.hook.text}” ×${a.structure.hook.count}`}</Text>}
      </View>
      {a.sections.map((s, i) => (
        <View key={i} style={[cardStyle(t, { padded: true }), { gap: 4 }]} testID={`form-section-${i + 1}`}>
          <Row>
            <Text style={{ flex: 1, color: t.text, fontSize: font.body, fontWeight: '600' }}>{s.label || KIND_NAME[s.kind]}</Text>
            <Text style={{ color: t.textDim, fontSize: font.small, fontFamily: t.preset.labelFont }} testID={`scheme-${i + 1}`}>
              {s.scheme}
            </Text>
          </Row>
          <Text style={{ color: t.textFaint, fontSize: font.small }}>
            {[`${s.lines.length} lines`, `about ${Math.round(s.syllables)} syllables a line`, s.repeatOf !== null ? `repeats ${a.sections[s.repeatOf].label || KIND_NAME[a.sections[s.repeatOf].kind]}` : null].filter(Boolean).join(' · ')}
          </Text>
          {s.lines.map((l, j) => (
            <Row key={j} style={{ gap: space.sm }}>
              <Text style={{ width: 16, color: t.preset.ink, fontSize: font.small, fontWeight: '700' }}>{s.scheme[j]}</Text>
              <Text style={{ flex: 1, color: t.textDim, fontSize: font.small }}>{l}</Text>
            </Row>
          ))}
        </View>
      ))}
    </>
  );
}

function Lyrics({ t, a }: { t: Theme; a: StudyAnalysis }) {
  const [shade, setShade] = useState(true);
  const colour = t.preset.spaces.songs;
  return (
    <>
      <Pressable onPress={() => setShade(!shade)} accessibilityRole="switch" accessibilityState={{ checked: shade }} testID="lyrics-shade">
        <Text style={{ color: t.preset.ink, fontSize: font.small }}>{shade ? 'Shading by pressure. Tap for plain text.' : 'Plain text. Tap to shade by pressure.'}</Text>
      </Pressable>
      {a.sections.map((s, si) => (
        <View key={si} style={{ gap: 2 }}>
          <Text style={{ color: t.textFaint, fontSize: font.small, fontWeight: '700', marginTop: space.sm }}>{s.label || KIND_NAME[s.kind]}</Text>
          {a.lines
            .filter((l) => l.section === si)
            .map((l, j) => (
              <Text key={j} style={{ color: t.text, fontSize: font.body + 1, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: shade ? alpha(colour, 0.06 + l.pressure * 0.4) : 'transparent', borderRadius: 2 }}>
                {l.text}
              </Text>
            ))}
        </View>
      ))}
    </>
  );
}
