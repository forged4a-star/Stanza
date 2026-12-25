/** The page of the world in use. */
import { Redirect } from 'expo-router';
import { useWorldId } from '../store/world';

export default function Home() {
  return <Redirect href={`/world/${useWorldId()}`} />;
}
