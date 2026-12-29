/** The whole song, counted: a few things to look at, what to leave alone, and the numbers behind them. */
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { Note } from '../../../core/mix/coach';
import { drillById } from '../../../core/mix/lessons';
import { lookAt } from '../../../core/mix/look';
import { isOpen } from '../../../core/mix/session';
import { LearnPage } from '../../../features/learn/parts';
import { Big, Lyric, Name, Say, Way } from '../../../features/mix/bits';
import { toSong, useMixSong } from '../../../features/mix/useMixSong';
import { findLine, useSong } from '../../../store/song';
import { FONT_FAMILIES } from '../../../ui/fontFamilies';
import { Button } from '../../../ui/kit';
import { Pressable } from '../../../ui/motion';
import { font, space, useTheme } from '../../../ui/theme';

/** how many to show before you ask for the rest */
const FEW = 3;

export default function LookAtSong() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { doc, mix } = useMixSong(id);
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [numbers, setNumbers] = useState(false);
  const look = useMemo(() => (doc ? lookAt(doc.sections, doc.song.title) : null), [doc]);
  const home = isOpen(mix) ? `/mix/song/${id}` : `/song/${id}`;
  if (!doc || !look) return <LearnPage title="The whole song" testID="look-page" home={home}>{null}</LearnPage>;

  if (!look.heard)
    return (
      <LearnPage title="The whole song" testID="look-page" home={home}>
        <Big>Put words to it first</Big>
        <Say>There’s nothing to count yet. Anything you sang is safe in the song.</Say>
        <Button kind="primary" title="Back to the page" onPress={() => toSong(id)} style={{ alignSelf: 'flex-start' }} />
      </LearnPage>
    );

  // one thing to keep is always in the first few, so it isn't only a list of problems
  const keep = look.notes.filter((n) => n.keep);
  const check = look.notes.filter((n) => !n.keep);
  const order = [...check.slice(0, keep.length ? FEW - 1 : FEW), ...keep.slice(0, 1), ...check.slice(keep.length ? FEW - 1 : FEW), ...keep.slice(1)];
  const shown = all ? order : order.slice(0, FEW);

  return (
    <LearnPage title="The whole song" testID="look-page" home={home}>
      <Big>{order.length ? 'What stands out' : 'Nothing stands out'}</Big>
      <Say>I can only count words. These are facts, and each one may be on purpose.</Say>
      <View style={{ marginTop: space.md }}>
        {shown.map((n) => (
          <Found key={n.id} n={n} line={findLine(doc, n.lineId)?.line.text.trim() ?? ''} open={open === n.id} onOpen={() => setOpen(open === n.id ? null : n.id)} songId={id} />
        ))}
      </View>
      {!all && order.length > FEW && <Way onPress={() => setAll(true)} testID="look-all">{`Show ${order.length - FEW} more`}</Way>}

      <Button kind="primary" title="Ask your AI app for an opinion" onPress={() => router.push(`/mix/ai/${id}?look=1` as never)} style={{ minHeight: 56, marginTop: space.lg }} testID="look-ai" />
      <Way onPress={() => setNumbers(!numbers)} testID="look-numbers">{numbers ? 'Hide the numbers' : 'See the numbers'}</Way>
      {numbers && (
        <View style={{ gap: space.md }} testID="look-table">
          <Say bright>{`${look.heard} lines are sung. ${look.fresh} of them are different, so ${Math.round((1 - look.fresh / look.heard) * 100)}% is something the listener already heard.`}</Say>
          {look.echo && <Say bright>{`${look.echo.n} different lines end on the same vowel, like “${look.echo.word}” and “${look.echo.other}”.`}</Say>}
          {look.parts.map((p) => (
            <View key={p.id}>
              <Name>{p.name.toLowerCase()}</Name>
              <Text style={{ color: t.text, fontSize: font.body + 1, lineHeight: 25 }}>{`${p.lines} ${p.lines === 1 ? 'line' : 'lines'}, about ${p.syllables} syllables each, rhyme ${p.rhyme}`}</Text>
            </View>
          ))}
          <Say>The same letter means the same end sound, loose rhymes included. A dot has no partner.</Say>
        </View>
      )}
      <Say>There’s no score. Sing it to someone, then ask which line they remember.</Say>
    </LearnPage>
  );
}

function Found({ n, line, open, onOpen, songId }: { n: Note; line: string; open: boolean; onOpen: () => void; songId: string }) {
  const t = useTheme();
  const drill = drillById(n.drill);
  const write = () => {
    useSong.getState().requestFocus(n.lineId, line.length);
    toSong(songId);
  };
  return (
    <View style={{ paddingVertical: space.sm }} testID={`look-${n.id.replace(/-.*/, '')}`}>
      <Pressable onPress={onOpen} style={{ minHeight: 64, justifyContent: 'center', gap: 2 }} accessibilityRole="button" accessibilityState={{ expanded: open }} testID="look-item">
        <Text style={{ color: n.keep ? t.accent : t.textDim, fontSize: font.body, lineHeight: 22 }}>{n.keep ? `Keep this · ${n.where}` : n.where}</Text>
        <Text style={{ color: t.text, fontFamily: FONT_FAMILIES.display.regular, fontSize: 20, lineHeight: 29 }}>{n.found}</Text>
      </Pressable>
      {open && (
        <View style={{ gap: space.sm, paddingBottom: space.md }}>
          {n.where.includes('line') && <Lyric>{line}</Lyric>}
          <Say>{n.feel}</Say>
          <Say bright testID="look-ask">{n.ask}</Say>
          <Way onPress={write} testID="look-write">Go to it on the page</Way>
          <Way onPress={() => router.push(`/learn/lesson/${n.lesson}?at=${encodeURIComponent(n.see)}` as never)} testID="look-read">Read why: {n.see.toLowerCase()}</Way>
          {drill && <Way onPress={() => router.push(`/learn/practice/${drill.id}` as never)} testID="look-drill">Practice this: {drill.title.toLowerCase()}</Way>}
        </View>
      )}
    </View>
  );
}
