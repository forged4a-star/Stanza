/** Take the song to an AI app of your choice, and bring the words back. Stanza itself sends nothing. */
import { useMemo, useState } from 'react';
import { Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { spotNotes } from '../../../core/mix/coach';
import { MIXES } from '../../../core/mix/lessons';
import { isOpen } from '../../../core/mix/session';
import { lookAt } from '../../../core/mix/look';
import { opinionFor, promptFor, readBack } from '../../../core/mix/prompt';
import { plain } from '../../../core/studio/content';
import { SONGCRAFT } from '../../../core/studio/songcraft';
import { sectionDisplayNames } from '../../../core/model';
import { LearnPage } from '../../../features/learn/parts';
import { Big, Name, Say, Way } from '../../../features/mix/bits';
import { takeWords } from '../../../features/mix/takeWords';
import { useMixSong } from '../../../features/mix/useMixSong';
import { copyToClipboard, readClipboard } from '../../../platform/clipboard';
import { findLine } from '../../../store/song';
import { toast } from '../../../ui/Dialogs';
import { FONT_FAMILIES } from '../../../ui/fontFamilies';
import { Button, Field, Row } from '../../../ui/kit';
import { NATIVE } from '../../../ui/motion';
import { font, space, useTheme } from '../../../ui/theme';

export default function TakeToAi() {
  const { id, line, look } = useLocalSearchParams<{ id: string; line?: string; look?: string }>();
  const t = useTheme();
  const { doc, mix, heart, notes } = useMixSong(id);
  const [all, setAll] = useState(false);
  const [back, setBack] = useState('');
  const [busy, setBusy] = useState(false);
  const L = SONGCRAFT.find((l) => l.id === (mix?.lesson || MIXES[0].lesson));
  const home = isOpen(mix) ? `/mix/song/${id}` : `/song/${id}`;
  const prompt = useMemo(() => {
    if (!doc || !L) return '';
    if (look) return opinionFor(doc.sections, lookAt(doc.sections, doc.song.title));
    const at = line ? findLine(doc, line) : null;
    const asked = at?.line.text.trim() ? { spot: `“${at.line.text.trim()}” in ${sectionDisplayNames(doc.sections)[at.s]}`, notes: spotNotes(doc.sections, { lineId: at.line.id }) } : { notes };
    return promptFor({ sections: doc.sections, heart: isOpen(mix) ? heart : null, lesson: { title: L.t, idea: plain(L.sum) }, ...asked });
  }, [doc, L, heart, notes, line, look, mix]);
  const parts = useMemo(() => (doc && back.trim() ? readBack(back, doc.sections) : []), [doc, back]);
  if (!doc || !L) return <LearnPage title="Your AI app" testID="ai-page" home={home}>{null}</LearnPage>;

  const names = sectionDisplayNames(doc.sections);
  const untouched = names.filter((_, i) => doc.sections[i].lines.some((l) => l.text.trim()) && !parts.some((p) => p.into === doc.sections[i].id));
  const fresh = parts.reduce((n, p) => n + p.lines.filter((l) => l.isNew).length, 0);

  const copy = async () => toast((await copyToClipboard(prompt)) ? 'Copied. Paste it into your AI app.' : 'Couldn’t copy. Hold the words below to select them.');
  const paste = async () => {
    const got = await readClipboard();
    if (!got?.trim()) return toast('Nothing to paste. Copy the song from your AI app first.');
    if (got.trim() === prompt.trim()) return toast('That’s still the prompt. Copy the song from your AI app first.');
    setBack(got);
  };
  const take = async () => {
    setBusy(true);
    try {
      const locked = await takeWords(parts);
      setBack('');
      toast(locked.length ? `Saved, but ${locked.join(' and ')} has a locked line and stayed as it was.` : 'Saved. How it was is in Older drafts.');
      router.dismissTo(home as never);
    } catch {
      toast('Couldn’t keep a copy first, so nothing was changed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <LearnPage title="Your AI app" testID="ai-page" home={home}>
      <Big>Take it with you</Big>
      <Say>{look ? 'Copy this into Claude, ChatGPT, Gemini or any other. It asks what a first-time listener would hear. What comes back is an opinion, so argue with it.' : 'Copy this into Claude, ChatGPT, Gemini or any other. It asks for one note at a time, and it won’t write lines unless you ask.'}</Say>
      <Row style={{ flexWrap: 'wrap' }}>
        <Button kind="primary" icon="copy-outline" title="Copy" onPress={() => void copy()} testID="ai-copy" />
        {NATIVE && <Button icon="share-outline" title="Send to an app" onPress={() => void Share.share({ message: prompt }).catch(() => {})} testID="ai-share" />}
      </Row>
      <Text selectable numberOfLines={all ? undefined : 7} style={{ color: t.textDim, fontSize: font.body, lineHeight: 23, marginTop: space.sm }} testID="ai-prompt">
        {prompt}
      </Text>
      <Way onPress={() => setAll(!all)} testID="ai-all">{all ? 'Show less' : 'Read all of it'}</Way>
      <Say>Stanza sends nothing by itself. Your words only go where you paste them.</Say>

      <View style={{ marginTop: space.xl, gap: space.md }}>
        <Big>Bring it back</Big>
        <Say>When you’re finished there, say “done”. Copy the song it sends, then paste it here.</Say>
        <Button icon="clipboard-outline" title="Paste" onPress={() => void paste()} style={{ alignSelf: 'flex-start' }} testID="ai-paste" />
        <Field value={back} onChangeText={setBack} multiline placeholder="or paste it in this box" accessibilityLabel="The song from your AI app" style={{ minHeight: 96, maxHeight: 220, textAlignVertical: 'top' }} testID="ai-back" />
      </View>
      {parts.length > 0 && (
        <View style={{ gap: space.md }} testID="ai-parts">
          <Say bright>{fresh ? `${fresh} ${fresh === 1 ? 'line is' : 'lines are'} new. Read them out loud first. Do they still sound like you?` : 'Nothing in it is new.'}</Say>
          {parts.map((p, i) => (
            <View key={i} style={{ marginTop: space.sm }}>
              <Name>{p.name.toLowerCase()}{p.into ? '' : ', a new part'}</Name>
              {p.lines.map((l, k) => (
                <Text key={k} style={{ color: l.isNew ? t.accent : t.textDim, fontFamily: FONT_FAMILIES.display.regular, fontSize: 19, lineHeight: 30 }} accessibilityLabel={l.isNew ? `New: ${l.text}` : l.text}>
                  {l.text}
                </Text>
              ))}
            </View>
          ))}
          {untouched.length > 0 && <Say>{`${untouched.join(', ')} ${untouched.length === 1 ? 'isn’t' : 'aren’t'} in what you pasted, so ${untouched.length === 1 ? 'it stays' : 'they stay'} as ${untouched.length === 1 ? 'it is' : 'they are'}.`}</Say>}
          <Button kind="primary" title="Use these words" busy={busy} disabled={!fresh && parts.every((p) => p.into)} onPress={() => void take()} style={{ minHeight: 56 }} testID="ai-take" />
          <Say>What you have now is kept as an older draft.</Say>
        </View>
      )}
    </LearnPage>
  );
}
