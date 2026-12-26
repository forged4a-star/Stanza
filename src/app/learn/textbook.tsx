/** Every songwriting lesson, in order. Open any of them. */
import { router } from 'expo-router';
import { CraftPath } from '../../features/learn/CraftPath';
import { LearnPage } from '../../features/learn/parts';
import { IconButton } from '../../ui/kit';

export default function Textbook() {
  return (
    <LearnPage title="Textbook" testID="textbook-page" home="/learn?track=songwriting" right={<IconButton icon="search" label="Search lessons and terms" onPress={() => router.push('/search')} testID="textbook-search" />}>
      <CraftPath />
    </LearnPage>
  );
}
