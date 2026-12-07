import { useLocalSearchParams } from 'expo-router';
import { KitScreen } from '../../features/kit/KitScreen';

export default function KitPage() {
  const { songId } = useLocalSearchParams<{ songId: string }>();
  return <KitScreen key={songId} songId={songId!} />;
}
