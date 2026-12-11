/**
 * Ask for the microphone. If it is refused, say why it is needed and offer
 * to open the app's settings page, where it can be turned on (Android and
 * iOS stop showing the prompt after a refusal, so this is the only way back).
 */
import { Linking } from 'react-native';
import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { confirm } from '../ui/Dialogs';

export async function ensureMic(): Promise<boolean> {
  const now = await getRecordingPermissionsAsync();
  if (now.granted) return true;
  const asked = now.canAskAgain ? await requestRecordingPermissionsAsync() : now;
  if (asked.granted) return true;
  const open = await confirm(
    'Microphone is off',
    'Stanza needs the microphone to record takes and ideas, hear your chords and score your singing. Open Settings, tap Permissions, then Microphone, and choose "Allow".',
    'Open Settings'
  );
  if (open) void Linking.openSettings();
  return false;
}
