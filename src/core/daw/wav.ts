/** 24-bit WAV, any number of channels, for finished mixes. */
export function encodeWav24(channels: Float32Array[], sampleRate: number): Uint8Array {
  const n = channels[0]?.length ?? 0;
  const ch = channels.length;
  const size = n * ch * 3;
  const out = new Uint8Array(44 + size);
  const v = new DataView(out.buffer);
  const text = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  v.setUint32(4, 36 + size, true);
  text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * ch * 3, true);
  v.setUint16(32, ch * 3, true);
  v.setUint16(34, 24, true);
  text(36, 'data');
  v.setUint32(40, size, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const x = Math.round(Math.max(-1, Math.min(1, channels[c][i])) * 0x7fffff);
      out[o++] = x & 255;
      out[o++] = (x >> 8) & 255;
      out[o++] = (x >> 16) & 255;
    }
  }
  return out;
}

/** The loudest point of each of `n` equal slices, for drawing a waveform. */
export function peaks(x: Float32Array, n: number): Float32Array {
  const out = new Float32Array(n);
  const each = x.length / n;
  for (let i = 0; i < n; i++) {
    let m = 0;
    const end = Math.min(x.length, Math.ceil((i + 1) * each));
    for (let k = Math.floor(i * each); k < end; k++) m = Math.max(m, Math.abs(x[k]));
    out[i] = m;
  }
  return out;
}
