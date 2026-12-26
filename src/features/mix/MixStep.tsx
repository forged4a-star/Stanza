/** On the writing page while a Mix is under way: what you are writing from, and the way back to the coach. */
import { StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { isOpen } from '../../core/mix/session';
import type { SongDoc } from '../../core/model';
import { useMix } from '../../store/mix';
import { useSong } from '../../store/song';
import { toast } from '../../ui/Dialogs';
import { QUIET_ITALIC } from '../../ui/fontFamilies';
import { IconButton } from '../../ui/kit';
import { Pressable, Rise } from '../../ui/motion';
import { font, space, TAP, useTheme } from '../../ui/theme';
import { useCoach } from './useMixSong';

export function MixPrompt({ songId }: { songId: string }) {
  const t = useTheme();
  const mix = useMix((s) => s.sessions[songId]);
  if (!isOpen(mix) || mix.heart || !mix.prompt) return null;
  return (
    <Text style={{ color: t.textDim, fontFamily: QUIET_ITALIC, fontSize: 17, lineHeight: 25, marginBottom: space.lg }} testID="mix-prompt">
      {mix.prompt}
    </Text>
  );
}

export function MixStep({ doc, old }: { doc: SongDoc; /** the old writing screen, which has no menu behind its title */ old?: boolean }) {
  const t = useTheme();
  const mix = useMix((s) => s.sessions[doc.song.id]);
  const sung = useSong((s) => s.recordings.length > 0);
  const { note } = useCoach(doc, mix);
  if (!isOpen(mix) || mix.hid) return null;
  const hide = () => {
    useMix.getState().put(doc.song.id, { hid: 1 });
    toast(old ? 'Hidden. “Take to coach” is behind the title on the new writing screen.' : 'Hidden. Tap the title, then “Take to coach”, to go back.');
  };
  if (!mix.heart && !sung && !doc.sections.some((s) => s.lines.some((l) => l.text.trim()))) return null;
  return (
    <Rise from={8} style={styles.wrap}>
      <Pressable onPress={() => router.push(`/mix/song/${doc.song.id}` as never)} style={styles.step} accessibilityRole="button" testID="mix-step">
        {mix.heart && note && (
          <Text style={{ color: t.textDim, fontFamily: QUIET_ITALIC, fontSize: 16, lineHeight: 23, textAlign: 'center' }} numberOfLines={3}>
            {note.ask}
          </Text>
        )}
        <Text style={{ color: t.accent, fontSize: font.body + 1, lineHeight: 26 }}>{mix.heart ? 'Back to the coach ›' : 'That’s my draft ›'}</Text>
      </Pressable>
      <IconButton icon="close" label="Hide the way back to the coach" onPress={hide} testID="mix-hide" />
    </Rise>
  );
}

const styles = StyleSheet.create({
  // the left inset matches the x, so the words stay centered
  wrap: { flexDirection: 'row', alignItems: 'center', paddingLeft: TAP + space.sm, paddingRight: space.sm, maxWidth: 760, width: '100%', alignSelf: 'center' },
  step: { flex: 1, minHeight: TAP, alignItems: 'center', justifyContent: 'center', gap: 2 },
});
