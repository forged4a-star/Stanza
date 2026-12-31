/** What you play, for the filter on Learn. On its own so settings don't load every lesson when the app opens. */
import type { BandPartId } from './band';

export const PLAYS: [BandPartId, string][] = [['sfx', 'SFX'], ['lead', 'Lead'], ['rhythm', 'Rhythm'], ['keys', 'Keys'], ['drums', 'Drums'], ['bass', 'Bass'], ['vocals', 'Vocals']];
