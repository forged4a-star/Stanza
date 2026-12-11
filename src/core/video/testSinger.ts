/**
 * Test helper: a synthetic "singer". Each syllable is a voiced harmonic tone
 * with a short attack and release, so syllables sung back to back still have
 * the small dip in loudness a consonant makes. Everything else is silence.
 */
export interface SungLine {
  /** seconds */
  syllableStarts: number[];
  syllableLen: number;
  /** Hz per syllable (default alternates 220 and 247) */
  pitches?: number[];
  /** loudness per syllable 0..1 (default 0.5) */
  gains?: number[];
}

export function sing(plan: { line: SungLine[]; total?: number }, sr = 16000): Float32Array {
  const end = Math.max(plan.total ?? 0, ...plan.line.flatMap((l) => l.syllableStarts.map((s) => s + l.syllableLen))) + 0.5;
  const x = new Float32Array(Math.ceil(end * sr));
  const attack = 0.015 * sr;
  const release = 0.012 * sr;
  for (const l of plan.line) {
    l.syllableStarts.forEach((s, k) => {
      const f = l.pitches?.[k] ?? (k % 2 ? 247 : 220);
      const g = l.gains?.[k] ?? 0.5;
      const a = Math.floor(s * sr);
      const n = Math.floor(l.syllableLen * sr);
      for (let i = 0; i < n && a + i < x.length; i++) {
        const env = Math.min(1, i / attack, (n - i) / release);
        const t = i / sr;
        x[a + i] += g * env * (0.6 * Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t) + 0.1 * Math.sin(6 * Math.PI * f * t));
      }
    });
  }
  return x;
}
