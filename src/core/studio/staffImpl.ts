// @ts-nocheck
// The typed surface, with colours, is in staff.ts.
import { GLYPH } from './glyphs';
import { impl as T } from './theoryImpl';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------- Engraved staff ----------
   items: {n:['C4','E4'] or note objects, d:'w|h|hd|q|qd|e', r:rest, bar:1, end:1, label, c:class} ; 10px = one staff space */
export const staffImpl = (() => {
  const g = (id, x, y, s = .1) => `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})" d="${GLYPH[id]}"/>`;
  const D = n => n.o * 7 + n.l, BOT = { treble: 30, bass: 18 };
  const ACCW = { '-2': 18, '-1': 11, 0: 9, 1: 12, 2: 12 }, ACCG = { '-2': 'dflat', '-1': 'flat', 0: 'natural', 1: 'sharp', 2: 'dsharp' };
  const BEATS = { w: 4, hd: 3, h: 2, qd: 1.5, q: 1, e: .5 };
  const svg = ({ clef = 'treble', key = 0, time, items = [], gap = 1, min = 0, title = 'Music staff' }) => {
    const grand = clef === 'grand', tops = grand ? { treble: 0, bass: 90 } : { [clef]: 0 }, Y = (n, c) => tops[c] + 40 - (D(n) - BOT[c]) * 5;
    let x = 8, out = '', top = -22, bot = grand ? 134 : 46;
    const see = y => { top = Math.min(top, y - 9); bot = Math.max(bot, y + 9); };
    for (const c in tops) { out += g(c, x, tops[c] + (c === 'treble' ? 30 : 10)); if (c === 'treble') { see(-18); see(50); } }
    x += 32; const sigs = {}; T.sigLetters(key).forEach((l, i) => {
      sigs[l] = Math.sign(key);
      const o = key > 0 ? [5, 5, 5, 5, 4, 5, 4][i] : [4, 5, 4, 5, 4, 5, 4][i];
      for (const c in tops) out += g(key > 0 ? 'sharp' : 'flat', x + i * 10, Y({ l, o: o - (c === 'bass' ? 2 : 0) }, c));
    });
    x += Math.abs(key) * 10 + (key ? 8 : 0);
    if (time) { for (const c in tops) out += g('t' + time[0], x, tops[c] + 10) + g('t' + time[1], x, tops[c] + 30); x += 28; }
    x += 6; let mem = {}, beat = 0, group = [];
    const beam = () => {
      if (!group.length) return;
      const ups = group[0].up, ext = ups ? Math.min(...group.map(q => q.y0)) - 30 : Math.max(...group.map(q => q.y1)) + 30; see(ext);
      group.forEach(q => { q.put(`<path class="ln" d="M${q.sx} ${q.near}V${ext}"/>`); });
      if (group.length > 1) out += `<path d="M${group[0].sx - .6} ${ext}H${group.at(-1).sx + .6}v${ups ? 5 : -5}H${group[0].sx - .6}z"/>`;
      else out += g(ups ? 'flagU' : 'flagD', group[0].sx - .6, ext);
      group = [];
    };
    items.forEach((it, i) => {
      if (it.bar || it.end) {
        beam(); mem = {}; beat = 0; const b = grand ? 130 : 40; x += 2;
        out += it.end ? `<path class="ln" d="M${x} 0V${b}"/><path d="M${x + 4} 0h4v${b}h-4z"/>` : `<path class="ln" d="M${x} 0V${b}"/>`; x += it.end ? 8 : 14; return;
      }
      const d = it.d || 'w', beats = BEATS[d];
      if (it.r) { beam(); const id = { w: 'rw', h: 'rh', q: 'rq', e: 'r8' }[d[0]]; out += `<g class="n ${it.c || ''}" data-i="${i}">${g(id, x, d === 'w' ? 10 : 20)}</g>`; x += Math.max(24, 13 + beats * 15) * gap; beat += beats; return; }
      if (beat % 1 === 0) beam();
      const ns = [].concat(it.n).map(n => typeof n === 'string' ? T.parse(n) : n).sort((a, b) => D(a) - D(b));
      const cl = n => grand ? (T.midi(n) >= 60 ? 'treble' : 'bass') : clef;
      let s = '', acc = [], col = 0, lastY = 999;
      [...ns].reverse().forEach(n => {
        const k = n.l + ',' + n.o, cur = mem[k] ?? sigs[n.l] ?? 0; if (n.a === cur) return; mem[k] = n.a;
        const y = Y(n, cl(n)); col = lastY !== 999 && Math.abs(y - lastY) < 28 ? col + 1 : 0; lastY = y; acc.push({ n, y, col });
      });
      const x0 = x, aw = acc.length ? (Math.max(...acc.map(a => a.col)) + 1) * 11 + 3 : 0; x += aw;
      acc.forEach(a => { s += g(ACCG[a.n.a] || 'sharp', x - 3 - ACCW[a.n.a] - a.col * 11, a.y); });
      const ys = ns.map(n => Y(n, cl(n))), c0 = cl(ns[0]), mid = tops[c0] + 20, hi = ys.at(-1), lo = ys[0];
      const up = lo - mid > mid - hi || (lo - mid === mid - hi && lo > mid), hw = d === 'w' ? 16.9 : 11.8; let shift = false, second = false;
      ns.forEach((n, j) => {
        const y = ys[j]; shift = j && D(n) - D(ns[j - 1]) === 1 && cl(n) === cl(ns[j - 1]) ? !shift : false; second ||= shift; const nx = x + (shift ? hw : 0), t = tops[cl(n)];
        for (let q = t + 50; q <= y; q += 10) s += `<path class="ln" d="M${nx - 4} ${q}h${hw + 8}"/>`;
        for (let q = t - 10; q >= y; q -= 10) s += `<path class="ln" d="M${nx - 4} ${q}h${hw + 8}"/>`;
        s += g(d === 'w' ? 'whole' : d[0] === 'h' ? 'half' : 'black', nx, y);
        if (d[1] === 'd') s += `<circle cx="${nx + hw + 5}" cy="${y % 10 ? y : y - 5}" r="1.9"/>`; see(y);
      });
      const sx = up ? x + hw - .6 : x + .6, idx = out.length;
      if (d !== 'w' && d !== 'e') { const e = up ? hi - 34 : lo + 34; see(e); s += `<path class="ln" d="M${sx} ${up ? lo : hi}V${e}"/>`; }
      out += `<g class="n ${it.c || ''}" data-i="${i}" data-x="${x0} ${x + hw + (second ? hw : 0)}">${s}</g>`;
      if (d === 'e') { const item = { up: group.length ? group[0].up : up, y0: hi, y1: lo }; item.sx = item.up ? x + hw - .6 : x + .6; item.near = item.up ? lo : hi; item.put = q => { out += q; }; group.push(item); }
      if (it.label) out += `<text x="${x + hw / 2}" y="@@" text-anchor="middle">${esc(it.label)}</text>`;
      x += Math.max(hw + (second ? hw : 0) + 12, (d === 'w' ? 40 : 19 + beats * 15), it.label ? it.label.length * 7.4 + 8 : 0) * gap; beat += beats;
    });
    beam(); const W = Math.max(min, x + 4), lab = items.some(i => i.label); if (lab) bot += 18;
    let lines = ''; for (const c in tops) for (let i = 0; i < 5; i++) lines += `<path class="sl" d="M0 ${tops[c] + i * 10}H${W}"/>`;
    if (grand) lines += '<path class="ln" d="M.5 0V130"/>';
    return `<svg class="staff" role="img" aria-label="${esc(title)}" viewBox="0 ${top} ${W} ${bot - top}" style="--w:${Math.round(W)};--h:${Math.round(bot - top)}">${lines}${out.replace(/@@/g, bot - 5)}</svg>`;
  };
  return { svg };
})();

