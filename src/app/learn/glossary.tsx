/** Every term, in plain words, with the lesson that teaches it. */
import { router } from 'expo-router';
import { GLOSSARY } from '../../core/studio/content';
import { LearnPage } from '../../features/learn/parts';
import { ListItem } from '../../ui/kit';

export default function Glossary() {
  return (
    <LearnPage title="Glossary" testID="glossary-page">
      {GLOSSARY.map(([term, meaning, lesson]) => (
        <ListItem key={term} title={term} subtitle={meaning} onPress={() => router.push(`/learn/lesson/${lesson}` as never)} testID={`term-${term}`} />
      ))}
    </LearnPage>
  );
}
