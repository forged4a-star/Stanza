import { STREAK_MS, type WritingLog } from './writing';

/** Days you wrote for a minute or answered a question. */
export function activeDays(log: WritingLog, practice: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, d] of Object.entries(log)) if (d.ms >= STREAK_MS) out[k] = 1;
  for (const [k, n] of Object.entries(practice)) if (n > 0) out[k] = 1;
  return out;
}
