/** One beat of the plot map: its name, kind, tension 0–10, notes, its act, and what it links to. */
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BEAT_KINDS, BEAT_LABEL } from '../../../../core/stories/templates';
import { getDb } from '../../../../db/client';
import * as S from '../../../../db/stories';
import { SaveField } from '../../../../features/comics/SaveField';
import { LinksBlock } from '../../../../features/stories/LinksBlock';
import { choose, toast } from '../../../../ui/Dialogs';
import { Chip, Empty, IconButton, Row, pageStyle } from '../../../../ui/kit';
import { displayText, font, space, TAP, useTheme } from '../../../../ui/theme';

export default function BeatEditor() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id: storyId, beat: beatId } = useLocalSearchParams<{ id: string; beat: string }>();
  const [beat, setBeat] = useState<S.Beat | null | undefined>(undefined);
  const [acts, setActs] = useState<S.Act[]>([]);
  const [story, setStory] = useState<S.Story | null>(null);

  const load = useCallback(async () => {
    const db = await getDb();
    setBeat(await S.getBeat(db, beatId));
    setActs(await S.loadPlot(db, storyId));
    setStory(await S.getStory(db, storyId));
  }, [beatId, storyId]);
  useEffect(() => {
    void load();
  }, [load]);

  if (beat === null)
    return (
      <View style={[pageStyle(t), { paddingTop: insets.top, justifyContent: 'center' }]} testID="beat-page">
        <Empty icon="flag-outline" title="This beat is gone" hint="It may have been deleted." />
      </View>
    );
  if (!beat || !story) return <View style={pageStyle(t)} testID="beat-page" />;
  const act = acts.find((a) => a.id === beat.actId);
  const set = async (patch: Parameters<typeof S.updateBeat>[2]) => {
    await S.updateBeat(await getDb(), beat.id, patch);
    await load();
  };

  const menu = async () => {
    const i = act ? act.beats.findIndex((b) => b.id === beat.id) : -1;
    const pick = await choose(beat.title, [
      ...(i > 0 ? [{ label: 'Move earlier in the act', value: 'up' }] : []),
      ...(act && i < act.beats.length - 1 ? [{ label: 'Move later in the act', value: 'down' }] : []),
      ...(acts.length > 1 ? [{ label: 'Move to another act…', value: 'act' }] : []),
      { label: 'Delete beat', value: 'delete', danger: true },
    ]);
    const db = await getDb();
    if (pick === 'up') await S.moveBeat(db, beat.id, -1);
    else if (pick === 'down') await S.moveBeat(db, beat.id, 1);
    else if (pick === 'act') {
      const to = await choose('Move to', acts.filter((a) => a.id !== beat.actId).map((a) => ({ label: a.title, value: a.id })));
      if (to) await S.moveBeatToAct(db, beat.id, to);
    } else if (pick === 'delete') {
      await S.deleteBeat(db, beat.id);
      toast(`Deleted ${beat.title}`, { label: 'Undo', run: () => void getDb().then((d) => S.restoreBeat(d, beat.id)) });
      router.back();
      return;
    }
    await load();
  };

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="beat-page">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/story/${storyId}?tab=plot`))} testID="beat-back" />
        <View style={{ flex: 1 }}>
          <Text style={[{ color: t.text }, displayText(t, 20)]} numberOfLines={1}>
            Beat
          </Text>
          <Text style={{ color: t.textDim, fontSize: font.small }} numberOfLines={1}>{`${act?.title ?? ''} · ${story.title}`}</Text>
        </View>
        <IconButton icon="ellipsis-horizontal" label="Beat options" onPress={() => void menu()} testID="beat-menu" />
      </Row>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: space.xxl + insets.bottom, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <SaveField label="Name" value={beat.title} onSave={(v) => void getDb().then((db) => S.updateBeat(db, beat.id, { title: v }))} testID="beat-title" />
        <View style={{ gap: space.xs }}>
          <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700' }}>Kind</Text>
          <Row style={{ flexWrap: 'wrap', gap: space.xs }}>
            {BEAT_KINDS.map((k) => (
              <Chip key={k} label={BEAT_LABEL[k]} selected={beat.kind === k} onPress={() => void set({ kind: k })} testID={`beat-kind-${k}`} />
            ))}
          </Row>
        </View>
        <View style={{ gap: space.xs }}>
          <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700' }}>Tension</Text>
          <Row style={{ gap: space.sm }}>
            <IconButton icon="remove" label="Less tension" onPress={() => void set({ tension: beat.tension - 1 })} testID="tension-down" />
            <View style={{ flex: 1, flexDirection: 'row', gap: 3, height: 18 }} accessibilityLabel={`Tension ${beat.tension} of 10`} testID="beat-tension">
              {Array.from({ length: 10 }, (_, i) => (
                <View key={i} style={{ flex: 1, borderRadius: 2, backgroundColor: i < beat.tension ? t.preset.spaces.story : t.surface2 }} />
              ))}
            </View>
            <Text style={{ color: t.text, fontSize: font.body, width: 28, textAlign: 'center' }} testID="beat-tension-value">
              {beat.tension}
            </Text>
            <IconButton icon="add" label="More tension" onPress={() => void set({ tension: beat.tension + 1 })} testID="tension-up" />
          </Row>
        </View>
        <SaveField label="Notes" value={beat.notes} onSave={(v) => void getDb().then((db) => S.updateBeat(db, beat.id, { notes: v }))} multiline placeholder="What has to happen here, in your words" testID="beat-notes" style={{ minHeight: 100, textAlignVertical: 'top' }} />
        <LinksBlock
          worldId={story.worldId}
          of={{ type: 'beat', id: beat.id }}
          types={['section', 'song', 'comic_page', 'character', 'place']}
          title="Linked"
          hint="Link the sections that play this beat, songs that belong to it, and comic pages that show it."
          testID="beat-links"
        />
      </ScrollView>
    </View>
  );
}
