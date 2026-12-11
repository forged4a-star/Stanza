import { useLocalSearchParams } from 'expo-router';
import { BandScreen } from '../../features/band/BandScreen';

export default function BandPage() {
  const { songId } = useLocalSearchParams<{ songId: string }>();
  return <BandScreen key={songId} songId={songId!} />;
}
