/** Save an exported video to the phone's gallery, or hand it to the share sheet. */
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';

export async function saveToGallery(uri: string): Promise<boolean> {
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) return false;
  await MediaLibrary.saveToLibraryAsync(uri);
  return true;
}

export async function shareVideo(uri: string, mime: string): Promise<void> {
  await Sharing.shareAsync(uri, { mimeType: mime, dialogTitle: 'Share your lyric video' });
}

export const savesToGallery = true;
