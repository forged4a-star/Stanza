/** The one list of sounds, for songs, the piano and lessons alike. */
import { INSTRUMENTS } from '../../core/audio/synth';
import { useSettings } from '../../store/settings';
import { View } from 'react-native';
import { Chip } from '../../ui/kit';
import { space } from '../../ui/theme';

export function SoundPicker({ onPick }: { onPick?: () => void }) {
  const instrument = useSettings((s) => s.instrument);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }} testID="instrument">
      {INSTRUMENTS.map((x) => (
        <Chip key={x.id} label={x.label} selected={instrument === x.id} onPress={() => (useSettings.getState().set({ instrument: x.id }), onPick?.())} testID={`sound-${x.id}`} />
      ))}
    </View>
  );
}
