/** Where you were writing when a menu opened, so closing it can put you back. Null if you weren't. */
export const held: { at: { lineId: string; pos: number } | null } = { at: null };
