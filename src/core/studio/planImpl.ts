// @ts-nocheck
// The typed surface is in plan.ts.
/* What the daily review asks. A miss is due at once; each time it is then answered right it waits longer.
   rev holds one record per question: key -> {b: times right in a row, due: day number, t: when it changed, l: level}. */
export const planImpl = {
  WAIT: [1, 3, 7, 16, 35], SIZE: 10,
  day: (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5), // the player's own calendar day
  key: (lesson, text) => { let h = 5381; for (const c of text) h = (h * 33 + c.codePointAt(0)) >>> 0; return `q:${lesson}:${h.toString(36)}`; }, // by wording, so new questions never shift old ones
  miss: (rev, key, due, l) => { rev[key] = { b: 0, due, t: Date.now(), ...(l === undefined ? {} : { l }) }; },
  hit: (rev, key, day) => { const r = rev[key]; if (r) rev[key] = { ...r, b: r.b + 1, due: day + planImpl.WAIT[Math.min(r.b, 4)], t: Date.now() }; },
  /* Due questions first, longest overdue leading, then weak spots, then things already covered. Half ear, half
     lessons when there is enough of both, taking turns. */
  build({ rev, day, known, weak = [], seen = [], size = planImpl.SIZE, rand = Math.random }) {
    const mix = a => a.map(k => [rand(), k]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    const due = Object.keys(rev).filter(k => known(k) && rev[k].due <= day).sort((a, b) => rev[a].due - rev[b].due || rev[a].b - rev[b].b), later = k => rev[k]?.due > day;
    const tiers = [due, mix(weak.filter(k => !later(k))), mix(seen.filter(k => !later(k)))], out = [], ear = k => k[0] === 'e';
    for (const tier of tiers) {
      const left = [...new Set(tier)].filter(k => known(k) && !out.includes(k));
      while (left.length && out.length < size) { const want = out.filter(ear).length < out.length / 2, i = left.findIndex(k => ear(k) === want); out.push(left.splice(Math.max(0, i), 1)[0]); }
    }
    const A = out.filter(k => !ear(k)), B = out.filter(ear), r = []; while (A.length || B.length) { if (A.length >= B.length && A.length) r.push(A.shift()); if (B.length && B.length >= A.length) r.push(B.shift()); }
    return { keys: r, due: r.filter(k => due.includes(k)).length };
  },
};
