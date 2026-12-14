export type WavBitDepth = 16 | 24;

export interface WavEncodeInput {
  channels: Float32Array[];
  sampleRate: number;
  bitDepth: WavBitDepth;
}

/**
 * Pure TypeScript PCM WAV binary encoder (16-bit and 24-bit signed little-endian).
 * Writes standard RIFF/WAVE/'fmt '/'data' headers.
 */
export function encodeWavPcm({
  channels,
  sampleRate,
  bitDepth,
}: WavEncodeInput): Uint8Array {
  if (channels.length === 0) {
    throw new Error("WAV kodlamak için en az bir ses kanalı gerekli.");
  }

  const numChannels = channels.length;
  const numFrames = channels[0].length;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const totalSize = 44 + dataSize;

  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  // RIFF header
  out[0] = 0x52; // R
  out[1] = 0x49; // I
  out[2] = 0x46; // F
  out[3] = 0x46; // F
  view.setUint32(4, totalSize - 8, true);
  out[8] = 0x57; // W
  out[9] = 0x41; // A
  out[10] = 0x56; // V
  out[11] = 0x45; // E

  // fmt chunk
  out[12] = 0x66; // f
  out[13] = 0x6d; // m
  out[14] = 0x74; // t
  out[15] = 0x20; // ' '
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // audio format = 1 (PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);

  // data chunk
  out[36] = 0x64; // d
  out[37] = 0x61; // a
  out[38] = 0x74; // t
  out[39] = 0x61; // a
  view.setUint32(40, dataSize, true);

  let offset = 44;
  if (bitDepth === 16) {
    for (let i = 0; i < numFrames; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const s = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
        const val = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
        view.setInt16(offset, val, true);
        offset += 2;
      }
    }
  } else {
    for (let i = 0; i < numFrames; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const s = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
        const val = s < 0 ? Math.round(s * 0x800000) : Math.round(s * 0x7fffff);
        out[offset] = val & 0xff;
        out[offset + 1] = (val >> 8) & 0xff;
        out[offset + 2] = (val >> 16) & 0xff;
        offset += 3;
      }
    }
  }

  return out;
}

export function normalizeChannels(
  channels: Float32Array[],
  targetPeak = 0.95
): { channels: Float32Array[]; peakBefore: number; gainDb: number } {
  let maxAbs = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > maxAbs) maxAbs = a;
    }
  }
  if (maxAbs < 1e-6) {
    return { channels, peakBefore: maxAbs, gainDb: 0 };
  }
  const factor = targetPeak / maxAbs;
  const gainDb = 20 * Math.log10(factor);
  const next = channels.map((ch) => {
    const arr = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) {
      arr[i] = Math.max(-1, Math.min(1, ch[i] * factor));
    }
    return arr;
  });
  return { channels: next, peakBefore: maxAbs, gainDb };
}

export function mixChannels(
  channels: Float32Array[],
  targetChannels: 1 | 2
): Float32Array[] {
  if (channels.length === targetChannels) return channels;
  const len = channels[0]?.length ?? 0;
  if (targetChannels === 1) {
    const mono = new Float32Array(len);
    const scale = 1 / channels.length;
    for (let i = 0; i < len; i++) {
      let sum = 0;
      for (let c = 0; c < channels.length; c++) sum += channels[c][i];
      mono[i] = sum * scale;
    }
    return [mono];
  }
  // Mono -> Stereo
  const left = new Float32Array(channels[0]);
  const right = new Float32Array(channels[0]);
  return [left, right];
}

export function createSampleChordWav(
  sampleRate = 44100,
  durationSec = 2.4
): Uint8Array {
  const frames = Math.floor(sampleRate * durationSec);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  const freqs = [261.63, 329.63, 392.0, 523.25]; // C major arpeggio

  for (let i = 0; i < frames; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.04) * Math.exp(-t * 1.15);
    let l = 0;
    let r = 0;
    for (let n = 0; n < freqs.length; n++) {
      const start = n * 0.18;
      if (t >= start) {
        const dt = t - start;
        const nEnv = Math.min(1, dt / 0.02) * Math.exp(-dt * 1.4);
        const wave = Math.sin(2 * Math.PI * freqs[n] * dt) * 0.22 * nEnv;
        l += wave * (n % 2 === 0 ? 1 : 0.72);
        r += wave * (n % 2 === 0 ? 0.72 : 1);
      }
    }
    left[i] = l * env;
    right[i] = r * env;
  }

  return encodeWavPcm({
    channels: [left, right],
    sampleRate,
    bitDepth: 16,
  });
}
