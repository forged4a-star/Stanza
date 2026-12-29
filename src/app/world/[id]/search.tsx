import { useLocalSearchParams } from 'expo-router';
import { SearchPage } from '../../../features/search/SearchPage';

export default function WorldSearch() {
  return <SearchPage worldId={useLocalSearchParams<{ id: string }>().id} />;
}
