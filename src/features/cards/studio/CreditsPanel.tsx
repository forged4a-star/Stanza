/** Who and what the card credits: song title, artist name, handle and a footer line. */
import { ScrollView } from 'react-native';
import type { Align } from '../../../core/cards/spec';
import { useCardStudio } from '../../../store/cardStudio';
import { useSettings } from '../../../store/settings';
import { Field, ToggleRow } from '../../../ui/kit';
import { space } from '../../../ui/theme';
import { ChipRow, ColourRow, Label } from './parts';

export function CreditsPanel() {
  const spec = useCardStudio((s) => s.spec);
  const content = useCardStudio((s) => s.content);
  const st = useCardStudio.getState;
  const c = spec.credits;
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
      <ToggleRow label={`Song title (${content.title})`} value={c.title} onChange={(v) => st().set('credits', { title: v })} testID="credit-title" />
      <ToggleRow label="Artist name" value={c.artist} onChange={(v) => st().set('credits', { artist: v })} testID="credit-artist" />
      {c.artist && (
        <Field
          label="Your artist name (kept for every card)"
          value={content.artist}
          onChangeText={(v) => {
            st().setCreditText({ artist: v });
            useSettings.getState().setLive({ artistName: v });
          }}
          placeholder="e.g. Sam Rivers"
          testID="artist-name"
        />
      )}
      <ToggleRow label="Handle" value={c.handle} onChange={(v) => st().set('credits', { handle: v })} testID="credit-handle" />
      {c.handle && (
        <Field
          label="Your handle"
          value={content.handle}
          onChangeText={(v) => {
            st().setCreditText({ handle: v });
            useSettings.getState().setLive({ handle: v });
          }}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="@yourname"
          testID="handle"
        />
      )}
      <Field label="Footer (optional)" value={c.footer} onChangeText={(v) => st().set('credits', { footer: v.slice(0, 80) }, { live: true })} placeholder="e.g. out Friday" testID="credit-footer" />
      <ToggleRow label="Credits at the top" value={c.place === 'top'} onChange={(v) => st().set('credits', { place: v ? 'top' : 'bottom' })} testID="credit-place" />
      <Label>Line up</Label>
      <ChipRow options={(['left', 'center', 'right'] as Align[]).map((a) => ({ value: a, label: { left: 'Left', center: 'Centre', right: 'Right' }[a] }))} value={c.align} onChange={(v) => st().set('credits', { align: v })} prefix="credit-align" />
      <ColourRow label="Credits colour" value={c.colour} onChange={(x) => st().set('credits', { colour: x })} testID="credit-colour" />
    </ScrollView>
  );
}
