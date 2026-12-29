/** "bVII7" → "b7:7": a Roman numeral as a scale step and chord type. */
const N: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7 };

export function romanToken(roman: string, mode: 'major' | 'minor'): string {
  const m = /^([b#]?)([IViv]+)(°|ø|\+)?(maj7|7)?$/.exec(roman);
  if (!m) return '1:maj';
  const n = N[m[2].toUpperCase()] ?? 1;
  const low = m[2] === m[2].toLowerCase();
  // in minor, III, VI and VII already mean the lowered steps
  const acc = m[1] || (mode === 'minor' && [3, 6, 7].includes(n) ? 'b' : '');
  const q = m[3] === '°' ? (m[4] ? 'dim7' : 'dim') : m[3] === 'ø' ? 'm7b5' : m[3] === '+' ? 'aug' : m[4] === 'maj7' ? (low ? 'mM7' : 'maj7') : m[4] ? (low ? 'm7' : '7') : low ? 'min' : 'maj';
  return `${acc}${n}:${q}`;
}
