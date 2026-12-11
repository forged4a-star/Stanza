/** Draw a card scene on a canvas (browser export), with the app's loaded web fonts. */
import type { Op } from '../../core/cards/scene';
import { cssFont, familyFor, gradientLine, splitAlpha } from './fonts';

function tile(op: Extract<Op, { kind: 'pattern' }>): HTMLCanvasElement {
  const s = Math.max(6, Math.round(36 * op.scale));
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const g = c.getContext('2d')!;
  g.fillStyle = op.colour;
  g.strokeStyle = op.colour;
  switch (op.pattern) {
    case 'dots':
      g.beginPath();
      g.arc(s / 2, s / 2, Math.max(0.8, s * 0.12), 0, Math.PI * 2);
      g.fill();
      break;
    case 'grid':
      g.lineWidth = 1.5;
      g.stroke(new Path2D(`M${s} 0V${s}M0 ${s}H${s}`));
      break;
    case 'stripes':
      g.lineWidth = 2;
      g.stroke(new Path2D(`M0 ${s - 1}H${s}`));
      break;
    case 'checker':
      g.fillRect(0, 0, s / 2, s / 2);
      g.fillRect(s / 2, s / 2, s / 2, s / 2);
      break;
    case 'waves':
      g.lineWidth = 2;
      g.stroke(new Path2D(`M0 ${s / 2}Q${s / 4} ${s * 0.2} ${s / 2} ${s / 2}T${s} ${s / 2}`));
      break;
  }
  return c;
}

function loadImage(uri: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = uri;
  });
}

export async function sceneToCanvas(ops: Op[], width: number, height: number): Promise<HTMLCanvasElement> {
  const families = new Set<string>();
  for (const o of ops) if (o.kind === 'text') families.add(familyFor(o.font, o.weight) ?? '');
  await Promise.all([...families].filter(Boolean).map((f) => document.fonts.load(`40px ${f}`).catch(() => undefined)));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  for (const op of ops) {
    ctx.save();
    switch (op.kind) {
      case 'rect': {
        ctx.globalAlpha = op.opacity ?? 1;
        const path = new Path2D();
        if (op.rx) path.roundRect(op.x, op.y, op.w, op.h, op.rx);
        else path.rect(op.x, op.y, op.w, op.h);
        if (op.fill !== 'none') {
          ctx.fillStyle = op.fill;
          ctx.fill(path);
        }
        if (op.stroke) {
          ctx.strokeStyle = op.stroke;
          ctx.lineWidth = op.strokeWidth ?? 1;
          ctx.stroke(path);
        }
        break;
      }
      case 'linear': {
        const g = gradientLine(op.angle, op.w, op.h);
        const grad = ctx.createLinearGradient(op.x + g.x1, op.y + g.y1, op.x + g.x2, op.y + g.y2);
        op.stops.forEach((s, k) => grad.addColorStop(op.stops.length === 1 ? 0 : k / (op.stops.length - 1), s));
        ctx.fillStyle = grad;
        ctx.fillRect(op.x, op.y, op.w, op.h);
        break;
      }
      case 'radial': {
        const grad = ctx.createRadialGradient(op.cx, op.cy, 0, op.cx, op.cy, op.r);
        op.stops.forEach((s, k) => grad.addColorStop(op.stops.length === 1 ? 0 : k / (op.stops.length - 1), s));
        ctx.globalAlpha = op.opacity ?? 1;
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
        break;
      }
      case 'pattern': {
        const p = ctx.createPattern(tile(op), 'repeat');
        if (p) {
          ctx.fillStyle = p;
          ctx.fillRect(op.x, op.y, op.w, op.h);
        }
        break;
      }
      case 'image': {
        const img = await loadImage(op.uri);
        if (img) {
          const s = Math.max(op.w / img.naturalWidth, op.h / img.naturalHeight);
          const dw = img.naturalWidth * s;
          const dh = img.naturalHeight * s;
          ctx.beginPath();
          ctx.rect(op.x, op.y, op.w, op.h);
          ctx.clip();
          ctx.drawImage(img, op.x + (op.w - dw) / 2, op.y + (op.h - dh) / 2, dw, dh);
        }
        break;
      }
      case 'path': {
        const p = new Path2D(op.d);
        ctx.globalAlpha = op.opacity ?? 1;
        ctx.lineCap = 'round';
        if (op.fill && op.fill !== 'none') {
          ctx.fillStyle = op.fill;
          ctx.fill(p);
        }
        if (op.stroke) {
          ctx.strokeStyle = op.stroke;
          ctx.lineWidth = op.strokeWidth ?? 1;
          ctx.stroke(p);
        }
        break;
      }
      case 'text': {
        ctx.font = cssFont(op.font, op.weight, op.size);
        (ctx as unknown as { letterSpacing: string }).letterSpacing = `${op.letterSpacing * op.size}px`;
        ctx.textAlign = op.anchor === 'middle' ? 'center' : op.anchor === 'end' ? 'right' : 'left';
        ctx.textBaseline = 'alphabetic';
        const fx = op.effect;
        if (fx?.kind === 'shadow') {
          ctx.fillStyle = fx.colour;
          ctx.fillText(op.text, op.x + op.size * 0.04, op.y + op.size * 0.06);
        }
        if (fx?.kind === 'glow') {
          ctx.globalAlpha = 0.45;
          ctx.strokeStyle = splitAlpha(fx.colour).colour;
          ctx.lineWidth = op.size * 0.16;
          ctx.lineJoin = 'round';
          ctx.strokeText(op.text, op.x, op.y);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = op.fill;
        ctx.fillText(op.text, op.x, op.y);
        if (fx?.kind === 'outline') {
          ctx.strokeStyle = fx.colour;
          ctx.lineWidth = Math.max(2, op.size * 0.04);
          ctx.strokeText(op.text, op.x, op.y);
        }
        break;
      }
    }
    ctx.restore();
  }
  return canvas;
}

export async function sceneToPng(ops: Op[], width: number, height: number): Promise<Uint8Array> {
  const canvas = await sceneToCanvas(ops, width, height);
  return new Promise((ok, bad) => canvas.toBlob(async (b) => (b ? ok(new Uint8Array(await b.arrayBuffer())) : bad(new Error('Could not make the picture.'))), 'image/png'));
}
