/** Art attached to comic pages and panels: pick an image, show it, open it full screen. Stanza keeps a copy and never edits it. */
import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { playableUri, writeAudio } from '../../audio/storage';
import { pickFile } from '../../platform/share';
import { toast } from '../../ui/Dialogs';
import { Icon, IconButton } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';

const EXT = /\.(png|jpe?g|webp|gif)$/i;

/** Ask for an image file and store a copy. Returns the stored name, or null. */
export async function pickArt(): Promise<string | null> {
  const f = await pickFile(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/*']);
  if (!f) return null;
  const m = EXT.exec(f.name);
  if (!m) {
    toast('Pick a PNG, JPG, WebP or GIF image');
    return null;
  }
  const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
  return writeAudio(f.bytes, ext);
}

export function useArtUri(name: string | null): string | null {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setUri(null);
    if (name)
      playableUri(name)
        .then((u) => live && setUri(u))
        .catch(() => live && setUri(null));
    return () => {
      live = false;
    };
  }, [name]);
  return uri;
}

/** A thumbnail of attached art; tap to open it full screen. */
export function ArtThumb({ name, height = 180, testID, label }: { name: string; height?: number; testID?: string; label: string }) {
  const t = useTheme();
  const uri = useArtUri(name);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="imagebutton" accessibilityLabel={`${label}. Open full screen`} testID={testID} style={{ height, borderWidth: t.preset.line, borderColor: t.border, borderRadius: t.r.md, overflow: 'hidden', backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}>
        {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" accessibilityIgnoresInvertColors /> : <Icon name="image-outline" size={28} color={t.textFaint} />}
      </Pressable>
      <ArtViewer uri={open ? uri : null} label={label} onClose={() => setOpen(false)} />
    </>
  );
}

export function ArtViewer({ uri, label, onClose }: { uri: string | null; label: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!uri} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top, paddingBottom: insets.bottom }} testID="art-viewer">
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs }}>
          <IconButton icon="close" label="Close" color="#fff" onPress={onClose} testID="art-close" />
          <Text style={{ color: '#ddd', fontSize: font.small }} numberOfLines={1}>
            {label}
          </Text>
        </View>
        {uri && <Image source={{ uri }} style={{ flex: 1 }} resizeMode="contain" accessibilityLabel={label} />}
      </View>
    </Modal>
  );
}
