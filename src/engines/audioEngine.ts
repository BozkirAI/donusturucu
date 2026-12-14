import {
  encodeWavPcm,
  mixChannels,
  normalizeChannels,
  type WavBitDepth,
} from "./wavEncoder";

export type TargetSampleRate = 22050 | 44100 | 48000;

export interface DecodedAudioMeta {
  name: string;
  originalBytes: number;
  duration: number;
  sampleRate: number;
  channels: number;
  peaks: number[];
  buffer: AudioBuffer;
}

export interface AudioProcessOptions {
  sampleRate: TargetSampleRate;
  channels: 1 | 2;
  bitDepth: WavBitDepth;
  normalize: boolean;
  trimStartSec: number;
  trimEndSec: number;
}

export interface ProcessedAudioResult {
  outputName: string;
  wavBytes: Uint8Array;
  duration: number;
  sampleRate: number;
  channels: number;
  bitDepth: WavBitDepth;
  gainDb: number;
  peaks: number[];
}

export function extractWaveformPeaks(
  channels: Float32Array[],
  bins = 120
): number[] {
  const src = channels[0];
  if (!src || src.length === 0) return Array(bins).fill(0);
  const blockSize = Math.max(1, Math.floor(src.length / bins));
  const peaks: number[] = [];
  for (let b = 0; b < bins; b++) {
    const start = b * blockSize;
    const end = Math.min(src.length, start + blockSize);
    let max = 0;
    for (let i = start; i < end; i++) {
      const v = Math.abs(src[i]);
      if (v > max) max = v;
    }
    peaks.push(max);
  }
  return peaks;
}

export async function decodeAudioFile(file: File): Promise<DecodedAudioMeta> {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const arr = await file.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arr.slice(0));
    const ch0 = audioBuffer.getChannelData(0);
    return {
      name: file.name,
      originalBytes: file.size,
      duration: audioBuffer.duration,
      sampleRate: audioBuffer.sampleRate,
      channels: audioBuffer.numberOfChannels,
      peaks: extractWaveformPeaks([ch0], 140),
      buffer: audioBuffer,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function processAudioToWav(
  meta: DecodedAudioMeta,
  options: AudioProcessOptions
): Promise<ProcessedAudioResult> {
  const startSec = Math.max(0, Math.min(options.trimStartSec, meta.duration - 0.05));
  const endSec = Math.max(startSec + 0.05, Math.min(options.trimEndSec, meta.duration));
  const trimDur = endSec - startSec;
  const targetFrames = Math.max(1, Math.round(trimDur * options.sampleRate));

  // Resample cleanly with OfflineAudioContext
  const offline = new OfflineAudioContext(
    meta.buffer.numberOfChannels,
    targetFrames,
    options.sampleRate
  );
  const src = offline.createBufferSource();
  src.buffer = meta.buffer;
  src.connect(offline.destination);
  src.start(0, startSec, trimDur);
  const rendered = await offline.startRendering();

  let chData: Float32Array[] = [];
  for (let c = 0; c < rendered.numberOfChannels; c++) {
    chData.push(new Float32Array(rendered.getChannelData(c)));
  }

  chData = mixChannels(chData, options.channels);

  let gainDb = 0;
  if (options.normalize) {
    const norm = normalizeChannels(chData, 0.95);
    chData = norm.channels;
    gainDb = norm.gainDb;
  }

  const wavBytes = encodeWavPcm({
    channels: chData,
    sampleRate: options.sampleRate,
    bitDepth: options.bitDepth,
  });

  const base = meta.name.replace(/\.[^.]+$/, "");
  const suffix = `${options.sampleRate / 1000}khz-${options.channels === 1 ? "mono" : "stereo"}-${options.bitDepth}bit`;

  return {
    outputName: `${base}-${suffix}.wav`,
    wavBytes,
    duration: trimDur,
    sampleRate: options.sampleRate,
    channels: options.channels,
    bitDepth: options.bitDepth,
    gainDb,
    peaks: extractWaveformPeaks(chData, 140),
  };
}
