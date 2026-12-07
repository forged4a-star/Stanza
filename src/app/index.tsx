/** App start: Home, or straight to the lyric page when the writer chose "Start on: last song". */
import { Redirect } from 'expo-router';
import { useSettings } from '../store/settings';

export default function Index() {
  const start = useSettings((s) => s.startScreen);
  return <Redirect href={start === 'write' ? '/write' : '/home'} />;
}
