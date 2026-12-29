/** Part of the world's own page now; old links land there. */
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function Moved() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={`/world/${id}`} />;
}
