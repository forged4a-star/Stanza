/** Phone: pick a photo for a card background. It is copied into the app, so the card keeps it after the gallery copy is gone. */
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { newId } from '../../core/util/id';
import { toast } from '../../ui/Dialogs';

export async function pickCardPhoto(): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    toast('Stanza needs access to your photos to use one on a card');
    return null;
  }
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: false, quality: 0.9 });
  if (res.canceled || !res.assets[0]) return null;
  try {
    const dir = new Directory(Paths.document, 'card-photos');
    if (!dir.exists) dir.create();
    const ext = /\.(png|jpe?g|webp|heic)(?:\?|$)/i.exec(res.assets[0].uri)?.[1]?.toLowerCase() ?? 'jpg';
    const out = new File(dir, `${newId()}.${ext}`);
    new File(res.assets[0].uri).copySync(out);
    return out.uri;
  } catch {
    toast('That photo could not be copied');
    return null;
  }
}
