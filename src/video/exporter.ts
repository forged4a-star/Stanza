/** Phone export (replaced by the native module in the next step). */
import type { RenderPlan } from '../core/video/plan';
import type { Background } from '../core/video/types';

export interface ExportResult {
  uri: string;
  name: string;
  mime: string;
  skipped: string[];
  bytes?: Uint8Array;
}

export const canExport = (background: Background) => background !== 'transparent';

export async function exportVideo(_plan: RenderPlan, _onProgress: (f: number) => void, _signal: AbortSignal, _name?: string): Promise<ExportResult> {
  throw new Error('Phone export arrives in the next update');
}
