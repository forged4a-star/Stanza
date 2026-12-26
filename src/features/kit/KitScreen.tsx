/**
 * Release kit: pick one look, tick what to make, press Make. Cards are saved
 * (photos on a phone, downloads on a PC), the lyric video of the hook is made
 * as a timed draft to open and fine-tune, and the caption is copied. A small
 * checklist remembers what has been posted. Nothing here writes words.
 */
import { createRef, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../ui/motion';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layoutCard, paginate } from '../../core/cards/layout';
import { CATEGORIES, allPresets } from '../../core/cards/presets';
import { buildScene } from '../../core/cards/scene';
import { DEFAULT_SPEC, SHAPE_HEIGHT, type CardContent, type CardSpec } from '../../core/cards/spec';
import { captionText, defaultKit, hookSection, kitItems, parseKit, videoLookFor, type Kit, type KitChoices, type KitItem } from '../../core/kit/plan';
import type { Recording, SongDoc } from '../../core/model';
import { safeFileName } from '../../core/export/formats';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { copyToClipboard } from '../../platform/clipboard';
import { linesOf } from '../../store/cardStudio';
import { getSettings } from '../../store/settings';
import { flushSaves } from '../../store/song';
import { useVideo } from '../../store/video';
import { toast } from '../../ui/Dialogs';
import { Button, Field, Icon, IconButton, Row, SectionTitle, ToggleRow, cardStyle, pageStyle } from '../../ui/kit';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';
import { exportCards, savesToGallery, type CardPage } from '../cards/exportCard';
import { SceneSvg } from '../cards/SceneSvg';
import { openSong } from '../nav/openSong';

type ItemState = { state: 'making' | 'done' | 'failed' | 'skipped'; note?: string };

const CHOICES: { key: keyof KitChoices; label: string; hint: string }[] = [
  { key: 'hook', label: 'Hook card', hint: 'The chorus (or the part you repeat most) on one card' },
  { key: 'sections', label: 'A card for each part', hint: 'Every part that has words' },
  { key: 'carousel', label: 'All the lyrics as a carousel', hint: 'Every line, split over cards big enough to read' },
  { key: 'story', label: 'Story card', hint: 'The hook, tall 9:16 for stories' },
  { key: 'video', label: 'Lyric video of the hook', hint: 'Timed to your newest take, as a draft to fine-tune' },
  { key: 'caption', label: 'Caption', hint: 'Title, your name, handle and hashtags, copied' },
];

/** the newest take of the hook, else the newest whole-song take */
function takeFor(recs: Recording[], sectionId: string | undefined): Recording | null {
  return recs.find((r) => r.sectionId === sectionId) ?? recs.find((r) => !r.sectionId) ?? null;
}

interface Loaded {
  doc: SongDoc;
  songCard: { spec: CardSpec; content: CardContent } | null;
  styles: repo.CardStyle[];
  recs: Recording[];
  artist: string;
  handle: string;
}

export function KitScreen({ songId }: { songId: string }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<Loaded | null>(null);
  const [kit, setKit] = useState<Kit>(defaultKit());
  const [states, setStates] = useState<Record<string, ItemState>>({});
  const [making, setMaking] = useState(false);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [dateText, setDateText] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const kitRef = useRef(kit);
  kitRef.current = kit;

  useEffect(() => {
    let live = true;
    void (async () => {
      await flushSaves();
      const db = await getDb();
      const [doc, songCard, styles, recs, raw, settings] = await Promise.all([repo.loadSong(db, songId), repo.getSongCard(db, songId), repo.listCardStyles(db), repo.listRecordings(db, songId), repo.getKit(db, songId), getSettings()]);
      if (!live) return;
      if (!doc) {
        toast('That song is gone');
        router.back();
        return;
      }
      setKit(parseKit(raw));
      setData({ doc, songCard, styles, recs, artist: settings.artistName, handle: settings.handle });
    })();
    return () => {
      live = false;
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        void getDb().then((db) => repo.saveKit(db, songId, kitRef.current));
      }
    };
  }, [songId]);

  const change = (patch: Partial<Kit>) => {
    const next = { ...kitRef.current, ...patch };
    kitRef.current = next;
    setKit(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      void getDb().then((db) => repo.saveKit(db, songId, next));
    }, 400);
  };

  const spec: CardSpec = kit.style.spec ?? data?.songCard?.spec ?? DEFAULT_SPEC;
  const items = useMemo(() => (data ? kitItems(data.doc, kit) : []), [data, kit]);

  const contentFor = useMemo(() => {
    if (!data) return null;
    const { lines, sections } = linesOf(data.doc);
    const known = new Set(lines.map((l) => l.id));
    const highlights = (data.songCard?.content.highlights ?? []).filter((h) => known.has(h.split(':')[0]));
    const title = data.doc.song.title.trim() || 'Untitled';
    return (item: KitItem): CardContent => ({ lineIds: item.lineIds, lines, highlights, title, artist: data.artist, handle: data.handle, sectionLabel: sections.find((s) => s.id === item.sectionId)?.name ?? '' });
  }, [data]);

  /** every picture the kit will save, drawn on screen so a phone can turn each into a PNG */
  const pages = useMemo(() => {
    const out: Record<string, CardPage[]> = {};
    if (!contentFor) return out;
    for (const it of items) {
      if (it.kind !== 'card' && it.kind !== 'carousel' && it.kind !== 'story') continue;
      const s: CardSpec = it.shape ? { ...spec, canvas: { ...spec.canvas, shape: it.shape } } : spec;
      const H = SHAPE_HEIGHT[s.canvas.shape];
      const parts = paginate(s, contentFor(it));
      out[it.id] = parts.map((c, i) => ({ ops: buildScene(s, c, layoutCard(s, c), { photoUri: s.background.photo, page: parts.length > 1 ? { n: i + 1, of: parts.length } : undefined }), width: 1080, height: H, ref: createRef() }));
    }
    return out;
  }, [items, spec, contentFor]);

  const looks = useMemo(() => {
    const all = allPresets();
    const firsts = CATEGORIES.map((c) => all.find((p) => p.category === c)).filter((p): p is NonNullable<typeof p> => !!p);
    return firsts.map((p) => ({ key: p.id, name: p.name.split(' · ')[0], presetId: p.id as string | null, spec: p.spec }));
  }, []);

  if (!data || !contentFor) return <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="kit" />;

  const hook = hookSection(data.doc);
  const caption = captionText(data.doc, kit, data.artist, data.handle);
  const hookContent = hook ? contentFor({ id: 'look', kind: 'card', name: '', sectionId: hook.id, lineIds: hook.lines.filter((l) => l.text.trim()).map((l) => l.id) }) : null;
  const take = takeFor(data.recs, hook?.id);
  const name = safeFileName(data.doc.song.title.trim() || 'Untitled');

  const mark = (id: string, s: ItemState) => setStates((m) => ({ ...m, [id]: s }));

  const makeVideo = async (): Promise<ItemState> => {
    if (!hook) return { state: 'skipped', note: 'No words yet' };
    if (!take) return { state: 'skipped', note: 'Record a take first, then make the kit again' };
    const v = useVideo.getState();
    const id = await v.create(songId, { recordingId: take.id });
    await v.open(id);
    v.update({ sectionIds: [hook.id], look: videoLookFor(spec), title: `${data.doc.song.title.trim() || 'Untitled'} – hook` });
    try {
      await v.timeLyrics();
    } catch {
      await v.flush();
      v.close();
      setVideoId(id);
      return { state: 'done', note: 'Draft made; the timing needs a hand in the editor' };
    }
    await v.flush();
    v.close();
    setVideoId(id);
    return { state: 'done', note: 'Timed draft ready to open' };
  };

  const make = async () => {
    setMaking(true);
    setStates({});
    setVideoId(null);
    let cards = 0;
    for (const it of items) {
      mark(it.id, { state: 'making' });
      try {
        if (it.kind === 'caption') {
          const ok = await copyToClipboard(caption);
          mark(it.id, ok ? { state: 'done', note: 'Copied' } : { state: 'failed', note: 'Could not copy; use Copy below' });
        } else if (it.kind === 'video') {
          mark(it.id, await makeVideo());
        } else {
          const p = pages[it.id] ?? [];
          const r = await exportCards(p, `${name} - ${it.name}`, { noShare: true });
          cards += r.saved;
          mark(it.id, r.saved === p.length ? { state: 'done', note: p.length > 1 ? `${p.length} cards` : undefined } : { state: 'failed', note: `Saved ${r.saved} of ${p.length}` });
        }
      } catch (e) {
        mark(it.id, { state: 'failed', note: e instanceof Error ? e.message : 'Something went wrong' });
      }
    }
    setMaking(false);
    toast(cards ? `${cards} ${cards === 1 ? 'card' : 'cards'} ${savesToGallery ? 'saved to your photos' : 'downloaded'}` : 'Kit made');
  };

  const leave = () => {
    if (router.canGoBack()) router.back();
    else openSong(songId);
  };

  const thumbW = 92;
  const lookKey = kit.style.presetId ?? (kit.style.spec ? 'custom' : 'card');

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="kit">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back to the song" onPress={leave} testID="kit-back" />
        <Text style={[{ flex: 1, color: t.text }, displayText(t, font.title)]} numberOfLines={1} accessibilityRole="header">
          Release kit
        </Text>
      </Row>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl * 2, maxWidth: 760, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: t.textDim, fontSize: font.small }}>
          Everything to post “{data.doc.song.title.trim() || 'Untitled'}”, in one look.
        </Text>
        {!hook ? (
          <Text style={{ color: t.text, marginTop: space.lg }}>Write some lines in the song first, then make a kit from them.</Text>
        ) : (
          <>
            <SectionTitle>1 · The look</SectionTitle>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Row style={{ gap: space.sm, alignItems: 'flex-start' }}>
                {[
                  ...(data.songCard ? [{ key: 'card', name: 'My card', presetId: null as string | null, spec: null as CardSpec | null, show: data.songCard.spec }] : []),
                  ...data.styles.map((s, i) => ({ key: `style-${i}`, name: s.name, presetId: null as string | null, spec: s.spec as CardSpec | null, show: s.spec })),
                  ...looks.map((l) => ({ key: l.key, name: l.name, presetId: l.presetId, spec: l.spec as CardSpec | null, show: l.spec })),
                ].map((l) => {
                  const on = l.key === lookKey || (l.key.startsWith('style-') && kit.style.spec === l.spec);
                  const sq = { ...l.show, canvas: { ...l.show.canvas, shape: 'square' as const } };
                  const ops = buildScene(sq, hookContent!, layoutCard(sq, hookContent!));
                  return (
                    <View key={l.key} style={{ width: thumbW, alignItems: 'center' }}>
                      <Pressable
                        testID={`kit-look-${l.key}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Use the ${l.name} look`}
                        accessibilityState={{ selected: on }}
                        aria-selected={on}
                        onPress={() => change({ style: { presetId: l.presetId, spec: l.key === 'card' ? null : l.spec } })}
                        style={{ borderWidth: 2, borderColor: on ? t.accent : 'transparent', borderRadius: 8, overflow: 'hidden' }}
                      >
                        <SceneSvg ops={ops} width={1080} height={1080} scale={(thumbW - 4) / 1080} />
                      </Pressable>
                      <Text style={{ color: on ? t.text : t.textDim, fontSize: font.small, textAlign: 'center' }} numberOfLines={1}>
                        {l.name}
                      </Text>
                    </View>
                  );
                })}
              </Row>
            </ScrollView>
            <Button compact icon="color-palette-outline" title="Design it in Card Studio" onPress={() => router.push({ pathname: '/card/[songId]', params: { songId } })} style={{ alignSelf: 'flex-start', marginTop: space.sm }} testID="kit-studio" />

            <SectionTitle>2 · What to make</SectionTitle>
            {CHOICES.map((c) => (
              <ToggleRow
                key={c.key}
                label={c.label}
                hint={c.key === 'video' && !take ? 'Needs a take of the song: record one first' : c.hint}
                value={kit.choices[c.key]}
                onChange={(v) => change({ choices: { ...kit.choices, [c.key]: v } })}
                testID={`kit-choice-${c.key}`}
              />
            ))}
            {kit.choices.caption && (
              <View style={{ marginTop: space.sm }}>
                <Field label="Your hashtags (saved with this song)" value={kit.hashtags} onChangeText={(v) => change({ hashtags: v })} placeholder="#newmusic #songwriter" autoCapitalize="none" testID="kit-hashtags" />
                <View style={[cardStyle(t, { padded: true }), { marginTop: space.sm }]}>
                  <Text style={{ color: t.text, fontSize: font.small }} selectable testID="kit-caption-text">
                    {caption}
                  </Text>
                </View>
                <Button compact icon="copy-outline" title="Copy caption" onPress={() => void copyToClipboard(caption).then((ok) => toast(ok ? 'Caption copied' : 'Could not copy'))} style={{ alignSelf: 'flex-start', marginTop: space.sm }} testID="kit-copy-caption" />
              </View>
            )}

            <SectionTitle>3 · Make it</SectionTitle>
            {items.map((it) => {
              const st = states[it.id];
              const p = pages[it.id];
              const icon = !st ? 'ellipse-outline' : st.state === 'done' ? 'checkmark-circle' : st.state === 'failed' ? 'alert-circle' : st.state === 'skipped' ? 'remove-circle-outline' : 'time-outline';
              return (
                <View key={it.id} testID={`kit-item-${it.id}`} style={[cardStyle(t, { padded: true }), { marginBottom: space.sm }]}>
                  <Row style={{ gap: space.sm }}>
                    <Icon name={icon} size={20} color={st?.state === 'done' ? t.accent : st?.state === 'failed' ? t.danger : t.textDim} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: t.text, fontWeight: '600' }}>{it.name}</Text>
                      <Text style={{ color: t.textDim, fontSize: font.small }} testID={`kit-state-${it.id}`}>
                        {st ? (st.state === 'making' ? 'Making…' : st.state === 'done' ? `Done${st.note ? ` · ${st.note}` : ''}` : st.state === 'skipped' ? `Skipped · ${st.note}` : `Failed · ${st.note}`) : p ? `${p.length} ${p.length === 1 ? 'card' : 'cards'}` : it.kind === 'video' ? (take ? `From “${take.title}”` : 'Needs a take') : 'Copied when made'}
                      </Text>
                    </View>
                  </Row>
                  {p && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space.sm }}>
                      <Row style={{ gap: space.xs }}>
                        {p.map((pg, i) => (
                          <SceneSvg key={i} ref={pg.ref} ops={pg.ops} width={pg.width} height={pg.height} scale={72 / 1080} />
                        ))}
                      </Row>
                    </ScrollView>
                  )}
                </View>
              );
            })}
            <Button kind="primary" icon="sparkles-outline" title={making ? 'Making…' : `Make ${items.length} ${items.length === 1 ? 'thing' : 'things'}`} busy={making} disabled={!items.length} onPress={() => void make()} testID="kit-make" />
            {videoId && <Button icon="film-outline" title="Open the video draft" onPress={() => router.push(`/video/${videoId}`)} style={{ marginTop: space.sm }} testID="kit-open-video" />}

            <SectionTitle>4 · Checklist</SectionTitle>
            {kit.checklist.map((c, i) => (
              <ToggleRow key={c.id} label={c.label} value={c.done} onChange={(v) => change({ checklist: kit.checklist.map((x, j) => (j === i ? { ...x, done: v } : x)) })} testID={`kit-check-${c.id}`} />
            ))}
            <Field
              label="Post date (YYYY-MM-DD)"
              value={dateText ?? kit.postDate ?? ''}
              onChangeText={(v) => {
                setDateText(v);
                const d = v.trim();
                if (!d) change({ postDate: null });
                else if (/^\d{4}-\d{2}-\d{2}$/.test(d)) change({ postDate: d });
              }}
              placeholder="2026-12-24"
              testID="kit-date"
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}
