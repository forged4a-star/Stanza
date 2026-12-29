/** "Coach this": one note about one spot, over the page. Closing it leaves you where you were. */
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { nextNote, spotNotes, type Note } from '../../core/mix/coach';
import { drillById } from '../../core/mix/lessons';
import { findLine, useSong } from '../../store/song';
import { BottomSheet } from '../../ui/BottomSheet';
import { FONT_FAMILIES } from '../../ui/fontFamilies';
import { Button } from '../../ui/kit';
import { Rise } from '../../ui/motion';
import { space, useTheme } from '../../ui/theme';
import { held } from '../page/held';
import { Lyric, Name, Say, Way } from './bits';
import { usePointed } from './useMixSong';

export interface Spot {
  lineId?: string;
  sectionId?: string;
}
interface Open {
  notes: Note[];
  seen: string[];
  /** the line asked about, for when there is no note */
  lineId: string;
  more: boolean;
}

export function CoachSheet({ spot, onClose }: { spot: Spot | null; onClose: () => void }) {
  const t = useTheme();
  const [x, setX] = useState<Open | null>(null);
  useEffect(() => {
    if (!spot) return;
    const { sections } = useSong.getState().doc!;
    const notes = spotNotes(sections, spot);
    const lines = sections.find((s) => s.id === spot.sectionId)?.lines.filter((l) => l.text.trim());
    setX({ notes, seen: [], lineId: spot.lineId ?? notes[0]?.lineId ?? lines?.[0]?.id ?? '', more: false });
  }, [spot]);
  const note = x && nextNote(x.notes, x.seen);
  const drill = note && drillById(note.drill);
  usePointed(spot ? drill?.id : undefined);
  const doc = useSong((s) => s.doc);
  const lineId = note?.lineId ?? x?.lineId;
  const line = doc && lineId ? findLine(doc, lineId)?.line : null;

  const close = () => {
    onClose();
    const at = held.at;
    held.at = null;
    // back to the word you were on, once the sheet is out of the way
    if (at) setTimeout(() => useSong.getState().requestFocus(at.lineId, at.pos), 260);
  };
  const leave = (to: string) => {
    onClose();
    held.at = null;
    useSong.setState({ focus: null });
    router.push(to as never);
  };
  const write = () => {
    onClose();
    held.at = null;
    if (line) setTimeout(() => useSong.getState().requestFocus(line.id, line.text.length), 260);
  };

  return (
    <BottomSheet visible={!!spot} onClose={close} height={0.56} light testID="coach-sheet">
      {x && doc && (
        <ScrollView contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: space.xl }} showsVerticalScrollIndicator={false}>
          {note ? (
            <Rise key={note.id} from={8} style={{ gap: space.sm }} testID={`spot-${note.id}`}>
              <Name>{note.keep ? `${note.where} · keep this` : note.where}</Name>
              <Lyric>{line?.text.trim()}</Lyric>
              <Say bright testID="spot-found">{note.found}</Say>
              <Say>{note.feel}</Say>
              <Text style={{ color: t.text, fontFamily: FONT_FAMILIES.display.regular, fontSize: 21, lineHeight: 30 }} testID="spot-ask">{note.ask}</Text>
              <Button kind="primary" title="Try it on the page" onPress={write} style={{ minHeight: 56, marginTop: space.sm }} testID="spot-write" />
              <Way onPress={() => setX({ ...x, seen: [...x.seen, note.id] })} testID="spot-next">{note.keep ? 'Kept. What else?' : 'Keep it as it is. What else?'}</Way>
            </Rise>
          ) : (
            <View style={{ gap: space.sm }} testID="spot-over">
              <Lyric>{line?.text.trim()}</Lyric>
              <Say bright>That’s all I can measure here.</Say>
              <Say>Sing it once without the page. If it comes back to you on its own, leave it alone.</Say>
              <Button kind="primary" title="Back to the page" onPress={close} style={{ minHeight: 56, marginTop: space.sm }} testID="spot-close" />
            </View>
          )}
          {!x.more && <Way onPress={() => setX({ ...x, more: true })} testID="spot-more">More help</Way>}
          {x.more && (
            <>
              <Way onPress={() => leave(`/mix/ai/${doc.song.id}?line=${lineId}`)} testID="spot-ai">Ask your AI app about it</Way>
              <Way onPress={() => leave(`/mix/look/${doc.song.id}`)} testID="spot-look">Look at the whole song</Way>
              {note && <Way onPress={() => leave(`/learn/lesson/${note.lesson}?at=${encodeURIComponent(note.see)}`)} testID="spot-read">Read why: {note.see.toLowerCase()}</Way>}
              {drill && <Way onPress={() => leave(`/learn/practice/${drill.id}`)} testID="spot-drill">Practice this: {drill.title.toLowerCase()}</Way>}
            </>
          )}
        </ScrollView>
      )}
    </BottomSheet>
  );
}
