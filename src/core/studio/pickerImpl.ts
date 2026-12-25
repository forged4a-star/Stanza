// @ts-nocheck
// The typed surface is in plan.ts.
/* Chooses the next question. Missed items come back sooner, but never straight away and never so often
   that they crowd out the rest. hist is what was asked lately, oldest first: [{id, ok, took}] where
   took is the wrong answer that was chosen. */
export const pickerImpl = {
  next(items, stats, hist, rand = Math.random) {
    const n = items.length, recent = hist.slice(-Math.max(6, n)), gap = n > 5 ? 2 : n > 2 ? 1 : 0; // questions that must pass before a repeat
    const barred = new Set(hist.slice(-gap || hist.length).map(h => h.id));
    if (n === 2) { const l = hist.slice(-3).map(h => h.id); if (l.length === 3 && l.every(x => x === l[0])) barred.add(l[0]); }
    if (n > 5) for (const { id } of items) if (hist.slice(-9).filter(h => h.id === id).length > 2) barred.add(id); // three in ten at the very most
    const w = items.map(({ id }) => {
      if (n > 1 && barred.has(id)) return 0;
      const [right, seen] = stats[id] || [0, 0]; let v = 1 + 3 * (1 - (right + 1) / (seen + 2)); // how shaky it is, 1 to 4
      if (n > 2) {
        const ago = [...recent].reverse().findIndex(h => h.id === id);
        if (ago < 0) v *= 2.2; else if (!recent[recent.length - 1 - ago].ok) v *= 1.8; // not seen lately, or due for another try
        v *= .4 ** recent.filter(h => h.id === id).length;
        if (hist.slice(-3).some(h => h.took === id)) v *= 1.5; // it was just mistaken for something else
      }
      return v;
    });
    let x = rand() * w.reduce((a, b) => a + b, 0); const i = w.findIndex(v => v > 0 && (x -= v) <= 0);
    return items[i < 0 ? w.findIndex(v => v > 0) : i];
  },
};
