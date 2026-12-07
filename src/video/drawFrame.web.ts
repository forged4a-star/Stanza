/**
 * Draw one frame of a render plan onto a 1080×1920 canvas (PC export).
 * Uses the same line layout rule and text measuring as the browser preview.
 */
import { layoutLine, LOOKS, reflow, type Placed } from '../core/video/looks';
import { fontFor } from '../core/video/measure';
import type { FramePlan, RenderPlan } from '../core/video/plan';
import { measurer } from './textMeasure';

export type MediaEl = HTMLVideoElement | HTMLImageElement;

export function layoutsFor(plan: RenderPlan): Placed[][] {
  return plan.lines.map((l) => layoutLine(l.words, measurer(LOOKS[l.look]), LOOKS[l.look]));
}

function drawCover(ctx: CanvasRenderingContext2D, el: MediaEl, W: number, H: number, zoom: number, tx: number, ty: number, alpha = 1) {
  const vw = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth;
  const vh = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight;
  if (!vw || !vh) return;
  // a hair of overscan: a clip's edge pixels blend with the background into a thin line
  const s = Math.max(W / vw, H / vh) * zoom * 1.004;
  const dw = vw * s;
  const dh = vh * s;
  ctx.globalAlpha = alpha;
  ctx.drawImage(el, (W - dw) / 2 + tx, (H - dh) / 2 + ty, dw, dh);
  ctx.globalAlpha = 1;
}

/**
 * `clipEl` / `fadeEl` are the media already positioned at the frame's source
 * time (the caller seeks videos). Null means "no clip" (solid background).
 */
export function drawFrame(ctx: CanvasRenderingContext2D, frame: FramePlan, plan: RenderPlan, layouts: Placed[][], clipEl: MediaEl | null, fadeEl: MediaEl | null) {
  const W = plan.width;
  const H = plan.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (plan.solid === 'transparent') ctx.clearRect(0, 0, W, H);
  else {
    ctx.fillStyle = plan.solid;
    ctx.fillRect(0, 0, W, H);
  }
  if (frame.clip && clipEl) {
    drawCover(ctx, clipEl, W, H, frame.clip.zoom, frame.clip.tx, frame.clip.ty);
    if (frame.clip.fadeFrom && fadeEl) drawCover(ctx, fadeEl, W, H, 1, 0, 0, frame.clip.fadeFrom.amount);
  }
  const scales = new Map<number, number[]>();
  for (const w of frame.words) {
    if (!scales.has(w.line)) scales.set(w.line, new Array(plan.lines[w.line].words.length).fill(1));
    scales.get(w.line)![w.word] = Math.max(1, w.scale);
  }
  const shifts = new Map<number, number[]>();
  for (const [li, sc] of scales) if (layouts[li]) shifts.set(li, reflow(layouts[li], sc));
  for (const w of frame.words) {
    const line = plan.lines[w.line];
    const placed = layouts[w.line]?.[w.word];
    if (!placed) continue;
    const look = LOOKS[line.look];
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, w.alpha));
    ctx.translate(placed.x + placed.width / 2 + w.dx + (shifts.get(w.line)?.[w.word] ?? 0), placed.y + w.dy);
    ctx.rotate((w.rot * Math.PI) / 180);
    ctx.scale(w.scale, w.scale);
    ctx.font = `${placed.size}px ${fontFor(look, w.weight)}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (w.glow) {
      ctx.shadowColor = w.colour;
      ctx.shadowBlur = 36;
    } else if (look.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 4;
    }
    ctx.fillStyle = w.colour;
    ctx.fillText(line.words[w.word], 0, 0);
    ctx.restore();
  }
  if (frame.flash > 0) {
    ctx.globalAlpha = frame.flash;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
}
