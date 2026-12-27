/** The studio is for a computer: a timeline, a mixer and a keyboard need the room. The web and desktop version is in Daw.web.tsx. */
import { router } from 'expo-router';
import { View } from 'react-native';
import { Button, Empty } from '../../ui/kit';

export function StudioHome() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
      <Empty icon="desktop-outline" title="The studio is on your computer" hint="Open Stanza for Windows to record in tracks and mix. A sync file carries your songs and takes across." />
      <Button title="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </View>
  );
}
export function Studio(_: { id: string }) {
  return <StudioHome />;
}
