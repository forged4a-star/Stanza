/** Browser: pick a photo for a card background, scaled down and kept as a data URL with the card. */
import { toast } from '../../ui/Dialogs';

const MAX = 1600;

export function pickCardPhoto(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    input.onchange = async () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) return resolve(null);
      try {
        const url = URL.createObjectURL(f);
        const img = new Image();
        img.src = url;
        await img.decode();
        const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k);
        c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.85));
      } catch {
        toast('That picture could not be opened');
        resolve(null);
      }
    };
    document.body.appendChild(input);
    input.click();
  });
}
