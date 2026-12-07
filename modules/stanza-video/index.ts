/** The native lyric-video encoder (Android). Null where it is not built in (web, Expo Go, iOS). */
import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';

export interface StanzaVideoNative {
  /** Encode the plan to an MP4 at outPath. Resolves with outPath. */
  export(planJson: string, outPath: string, clipUris: string[], soundUri: string | null, fontPaths: Record<string, string>): Promise<string>;
  cancel(): void;
  addListener(event: 'progress', listener: (e: { fraction: number }) => void): EventSubscription;
}

export default requireOptionalNativeModule<StanzaVideoNative>('StanzaVideo');
