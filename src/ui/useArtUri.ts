import { useEffect, useState } from 'react';
import { playableUri } from '../audio/storage';

/** A stored picture's address, or null while it loads or when it is gone. */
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
