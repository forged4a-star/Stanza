import { useLocalSearchParams } from 'expo-router';
import { Studio } from '../../features/daw/Daw';

export default function StudioPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Studio key={id} id={id} />;
}
