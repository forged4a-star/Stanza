/**
 * PC export: draw every frame of the plan on a canvas and encode it with the
 * browser's video encoder (WebCodecs) through Mediabunny.
 *
 * - Finished video, green and black overlays: MP4 with H.264. Audio is AAC
 *   where the browser can encode it, otherwise Opus (in the same MP4).
 * - Transparent overlay: WebM with VP9 and an alpha channel. Browsers rarely
 *   encode alpha themselves, so this encodes the picture and a black-and-white
 *   mask as two VP9 streams and joins them, the way Chrome does internally.
 */
import { AudioBufferSource, BufferTarget, CanvasSource, canEncodeAudio, EncodedPacket, EncodedVideoPacketSource, Mp4OutputFormat, Output, QUALITY_HIGH, WebMOutputFormat } from 'mediabunny';
import { decodeStored } from '../audio/decode';
import { LOOKS } from '../core/video/looks';
import { fontFor } from '../core/video/measure';
import type { RenderPlan } from '../core/video/plan';
import type { Background } from '../core/video/types';
import { clipUri } from './media';
import { drawFrame, layoutsFor, type MediaEl } from './drawFrame.web';

export interface ExportResult {
  uri: string;
  name: string;
  mime: string;
  /** clips that could not be read and were skipped */
  skipped: string[];
  /** the file itself (web), for downloading */
  bytes?: Uint8Array;
}

export const canExport = (_background: Background) => typeof VideoEncoder !== 'undefined';

const BITRATE = 8_000_000;

async function loadMedia(plan: RenderPlan, skipped: string[]): Promise<Map<number, MediaEl>> {
  const used = new Set<number>();
  for (const f of plan.frames) {
    if (f.clip) used.add(f.clip.index);
    if (f.clip?.fadeFrom) used.add(f.clip.fadeFrom.index);
  }
  const out = new Map<number, MediaEl>();
  for (const i of used) {
    const c = plan.clips[i];
    try {
      const src = await clipUri(c.file);
      if (c.kind === 'photo') {
        const img = new Image();
        img.src = src;
        await img.decode();
        out.set(i, img);
      } else {
        const v = document.createElement('video');
        v.muted = true;
        v.preload = 'auto';
        v.src = src;
        await new Promise<void>((ok, bad) => {
          v.onloadeddata = () => ok();
          v.onerror = () => bad(new Error('unreadable'));
          setTimeout(() => bad(new Error('timeout')), 15000);
        });
        out.set(i, v);
      }
    } catch {
      skipped.push(c.file);
    }
  }
  return out;
}

async function at(el: MediaEl | undefined, seconds: number): Promise<MediaEl | null> {
  if (!el) return null;
  if (!(el instanceof HTMLVideoElement)) return el;
  const target = Math.max(0, Math.min(seconds, (el.duration || seconds) - 0.04));
  if (Math.abs(el.currentTime - target) < 1 / 120) return el;
  await new Promise<void>((ok) => {
    const done = () => (el.removeEventListener('seeked', done), ok());
    el.addEventListener('seeked', done);
    el.currentTime = target;
    setTimeout(done, 3000);
  });
  return el;
}

async function soundBuffer(plan: RenderPlan): Promise<AudioBuffer | null> {
  if (!plan.sound) return null;
  const pcm = await decodeStored(plan.sound.file);
  const a = Math.floor(plan.sound.start * pcm.sampleRate);
  const b = Math.min(pcm.samples.length, Math.floor(plan.sound.end * pcm.sampleRate));
  const part = pcm.samples.slice(a, Math.max(a + 1, b));
  const buf = new AudioBuffer({ length: part.length, numberOfChannels: 1, sampleRate: pcm.sampleRate });
  buf.copyToChannel(part, 0);
  return buf;
}

async function loadFonts(plan: RenderPlan) {
  const families = new Set<string>();
  for (const l of plan.lines) for (const w of [1, 2, 3] as const) families.add(fontFor(LOOKS[l.look], w));
  await Promise.all([...families].map((f) => document.fonts.load(`48px ${f}`).catch(() => undefined)));
}

export async function exportVideo(plan: RenderPlan, onProgress: (f: number) => void, signal: AbortSignal, name = 'Lyric video'): Promise<ExportResult> {
  const skipped: string[] = [];
  const transparent = plan.solid === 'transparent';
  await loadFonts(plan);
  const media = await loadMedia(plan, skipped);
  const layouts = layoutsFor(plan);
  const canvas = document.createElement('canvas');
  canvas.width = plan.width;
  canvas.height = plan.height;
  const ctx = canvas.getContext('2d', { alpha: transparent, willReadFrequently: transparent })!;
  const audio = await soundBuffer(plan);

  const output = new Output({ format: transparent ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const aac = !transparent && (await canEncodeAudio('aac'));
  const audioSource = audio ? new AudioBufferSource({ codec: aac ? 'aac' : 'opus', bitrate: 160_000 }) : null;

  let colorEnc: VideoEncoder | null = null;
  let alphaEnc: VideoEncoder | null = null;
  let packetSource: EncodedVideoPacketSource | null = null;
  let canvasSource: CanvasSource | null = null;
  const colorQ: { chunk: EncodedVideoChunk; meta?: EncodedVideoChunkMetadata }[] = [];
  const alphaQ: EncodedVideoChunk[] = [];
  let mask: HTMLCanvasElement | null = null;

  if (transparent) {
    packetSource = new EncodedVideoPacketSource('vp9');
    output.addVideoTrack(packetSource, { frameRate: plan.fps });
    const config: VideoEncoderConfig = { codec: 'vp09.00.10.08', width: plan.width, height: plan.height, bitrate: BITRATE, framerate: plan.fps };
    colorEnc = new VideoEncoder({ output: (chunk, meta) => colorQ.push({ chunk, meta }), error: (e) => console.warn(e) });
    alphaEnc = new VideoEncoder({ output: (chunk) => alphaQ.push(chunk), error: (e) => console.warn(e) });
    colorEnc.configure(config);
    alphaEnc.configure(config);
    mask = document.createElement('canvas');
    mask.width = plan.width;
    mask.height = plan.height;
  } else {
    canvasSource = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH, keyFrameInterval: 2 });
    output.addVideoTrack(canvasSource, { frameRate: plan.fps });
  }
  if (audioSource) output.addAudioTrack(audioSource);
  await output.start();
  if (audioSource && audio) {
    await audioSource.add(audio);
    audioSource.close();
  }

  // pair colour and mask chunks as they come out, oldest first
  let firstPacket = true;
  const drain = async () => {
    while (colorQ.length && alphaQ.length) {
      const { chunk, meta } = colorQ.shift()!;
      const a = alphaQ.shift()!;
      const alphaBytes = new Uint8Array(a.byteLength);
      a.copyTo(alphaBytes);
      await packetSource!.add(EncodedPacket.fromEncodedChunk(chunk, { alpha: alphaBytes }), firstPacket ? meta : undefined);
      firstPacket = false;
    }
  };

  try {
    const n = plan.frames.length;
    for (let f = 0; f < n; f++) {
      if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
      const fr = plan.frames[f];
      let clipEl: MediaEl | null = null;
      let fadeEl: MediaEl | null = null;
      if (fr.clip) {
        clipEl = await at(media.get(fr.clip.index), fr.clip.sourceTime);
        if (!clipEl) {
          // unreadable clip: keep the nearest earlier clip that worked
          for (let g = f - 1; g >= 0 && !clipEl; g--) {
            const c = plan.frames[g].clip;
            if (c && media.has(c.index)) clipEl = await at(media.get(c.index), c.sourceTime);
          }
        }
        if (fr.clip.fadeFrom) fadeEl = await at(media.get(fr.clip.fadeFrom.index), fr.clip.fadeFrom.sourceTime);
      }
      drawFrame(ctx, fr, plan, layouts, clipEl, fadeEl);
      const ts = f / plan.fps;
      if (transparent) {
        const key = f % (plan.fps * 2) === 0;
        const vf = new VideoFrame(canvas, { timestamp: Math.round(ts * 1e6), duration: Math.round(1e6 / plan.fps), alpha: 'discard' });
        colorEnc!.encode(vf, { keyFrame: key });
        vf.close();
        // the mask: alpha as brightness
        const img = ctx.getImageData(0, 0, plan.width, plan.height);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const a = d[i + 3];
          d[i] = a;
          d[i + 1] = a;
          d[i + 2] = a;
          d[i + 3] = 255;
        }
        mask!.getContext('2d')!.putImageData(img, 0, 0);
        const mf = new VideoFrame(mask!, { timestamp: Math.round(ts * 1e6), duration: Math.round(1e6 / plan.fps) });
        alphaEnc!.encode(mf, { keyFrame: key });
        mf.close();
        if (colorEnc!.encodeQueueSize > 4) await colorEnc!.flush();
        if (alphaEnc!.encodeQueueSize > 4) await alphaEnc!.flush();
        await drain();
      } else {
        await canvasSource!.add(ts, 1 / plan.fps);
      }
      if (f % 3 === 0) onProgress(f / n);
    }
    if (transparent) {
      await colorEnc!.flush();
      await alphaEnc!.flush();
      await drain();
      packetSource!.close();
    } else canvasSource!.close();
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => undefined);
    throw e;
  } finally {
    colorEnc?.close();
    alphaEnc?.close();
  }
  onProgress(1);
  const bytes = new Uint8Array((output.target as BufferTarget).buffer!);
  const mime = transparent ? 'video/webm' : 'video/mp4';
  const file = `${name}${transparent ? ' (transparent).webm' : plan.solid === '#00FF00' ? ' (green screen).mp4' : plan.background === 'black' ? ' (black).mp4' : '.mp4'}`;
  return { uri: URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime })), name: file, mime, skipped, bytes };
}
