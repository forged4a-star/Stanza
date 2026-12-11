import { useLocalSearchParams } from 'expo-router';
import { CoachScreen } from '../../features/coach/CoachScreen';

export default function CoachPage() {
  const { songId } = useLocalSearchParams<{ songId: string }>();
  return <CoachScreen key={songId} songId={songId!} />;
}
