import { useEffect, useRef, useState } from "preact/hooks";
import {
  decodeAudioFile,
  processAudioToWav,
  type DecodedAudioMeta,
  type ProcessedAudioResult,
  type TargetSampleRate,
} from "../engines/audioEngine";
import { createSampleAudioFile } from "../engines/samples";
import type { WavBitDepth } from "../engines/wavEncoder";
import { downloadBytes, formatBytes, handleCardSpotlight } from "../lib/format";
import { DownloadActionButton } from "../components/ActionButtons";
import { IconSpark, IconUpload } from "../components/Icons";
import { SavingsBar } from "../components/SavingsBar";

interface AudioStudioProps {
  incomingFiles?: File[];
}

export default function AudioStudio({ incomingFiles }: AudioStudioProps) {
  const [meta, setMeta] = useState<DecodedAudioMeta | null>(null);
  const [sampleRate, setSampleRate] = useState<TargetSampleRate>(44100);
  const [channels, setChannels] = useState<1 | 2>(2);
  const [bitDepth, setBitDepth] = useState<WavBitDepth>(16);
  const [normalize, setNormalize] = useState(true);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);

  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ProcessedAudioResult | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadFile = async (file: File) => {
    setBusy(true);
    setError(null);
    setResult(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    try {
      const decoded = await decodeAudioFile(file);
      setMeta(decoded);
      setTrimStart(0);
      setTrimEnd(Number(decoded.duration.toFixed(2)));
      setChannels(decoded.channels >= 2 ? 2 : 1);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Ses dosyası çözümlenemedi. WAV, MP3, OGG veya M4A deneyin."
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (incomingFiles && incomingFiles.length > 0) {
      void loadFile(incomingFiles[0]);
    }
  }, [incomingFiles]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Draw crisp waveform with trim overlay on Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !meta) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cs = getComputedStyle(document.documentElement);
    const bg = cs.getPropertyValue("--surface-subtle").trim() || "#f5f5f5";
    const ink = cs.getPropertyValue("--ink-primary").trim() || "#000000";
    const muted = cs.getPropertyValue("--border-hairline").trim() || "#cccccc";

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const peaks = result?.peaks ?? meta.peaks;
    const barW = w / peaks.length;
    const startRatio = meta.duration > 0 ? trimStart / meta.duration : 0;
    const endRatio = meta.duration > 0 ? trimEnd / meta.duration : 1;

    for (let i = 0; i < peaks.length; i++) {
      const pos = i / peaks.length;
      const inRange = pos >= startRatio && pos <= endRatio;
      const amp = Math.max(0.04, peaks[i]);
      const barH = amp * (h * 0.84);
      const y = (h - barH) / 2;
      ctx.fillStyle = inRange ? ink : muted;
      ctx.fillRect(i * barW + 1, y, Math.max(1.5, barW - 2), barH);
    }
  }, [meta, trimStart, trimEnd, result]);

  const handleLoadSample = () => {
    const sample = createSampleAudioFile();
    void loadFile(sample);
  };

  const handleProcess = async () => {
    if (!meta) return;
    setBusy(true);
    setError(null);
    try {
      const res = await processAudioToWav(meta, {
        sampleRate,
        channels,
        bitDepth,
        normalize,
        trimStartSec: trimStart,
        trimEndSec: trimEnd,
      });
      setResult(res);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const copy = new Uint8Array(res.wavBytes.byteLength);
      copy.set(res.wavBytes);
      setPreviewUrl(URL.createObjectURL(new Blob([copy], { type: "audio/wav" })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ses işleme başarısız oldu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel-enter space-y-5">
      <div className="surface-card spotlight-card p-5" onMouseMove={handleCardSpotlight}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold" style={{ color: "var(--ink-primary)" }}>
              Ses ve Dalga Motoru (Web Audio API)
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
              Örnekleme hızı (22.05 / 44.1 / 48 kHz), Stereo ↔ Mono, ses normalizasyonu, baş/son kırpma ve 16/24-bit PCM WAV dışa aktarım
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              className="pressable btn-subtle inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <IconSpark size={14} />
              <span>Örnek Ses Yükle</span>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="audio/*"
              className="sr-only"
              aria-label="Ses dosyası seç"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                if (f) void loadFile(f);
                e.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="pressable btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <IconUpload size={14} />
              <span>Ses Dosyası Seç</span>
            </button>
          </div>
        </div>

        {/* Waveform canvas */}
        <div className="mt-5">
          {meta ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-code tabular-nums">
                <span className="font-bold" style={{ color: "var(--ink-primary)" }}>
                  {meta.name}
                </span>
                <span style={{ color: "var(--ink-secondary)" }}>
                  {(meta.sampleRate / 1000).toFixed(2)} kHz ·{" "}
                  {meta.channels === 1 ? "Mono" : `${meta.channels} Kanal`} ·{" "}
                  {meta.duration.toFixed(2)} sn · {formatBytes(meta.originalBytes)}
                </span>
              </div>
              <canvas
                ref={canvasRef}
                width={960}
                height={140}
                aria-label="Ses dalga formu grafiği"
                className="w-full h-32 rounded-xl border"
                style={{ borderColor: "var(--border-hairline)" }}
              />
            </div>
          ) : (
            <div
              className="hatch-surface rounded-xl border p-8 text-center"
              style={{ borderColor: "var(--border-hairline)" }}
            >
              <p className="text-sm font-semibold" style={{ color: "var(--ink-primary)" }}>
                Başlamak için bir ses dosyası bırakın veya tek tıkla örnek akor sesini yükleyin.
              </p>
              <p className="mt-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Tüm örnekleme, normalizasyon ve WAV kodlaması yerel Web Audio API ile yapılır.
              </p>
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="audio-sr" className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
              Örnekleme Hızı
            </label>
            <select
              id="audio-sr"
              value={sampleRate}
              onChange={(e) => setSampleRate(Number(e.currentTarget.value) as TargetSampleRate)}
              className="field-input font-mono-code text-xs"
            >
              <option value={48000}>48 kHz (Stüdyo / Video)</option>
              <option value={44100}>44.1 kHz (CD Standart)</option>
              <option value={22050}>22.05 kHz (Konuşma / Hafif)</option>
            </select>
          </div>

          <div>
            <span className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
              Kanal Yapısı
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={channels === 2}
                onClick={() => setChannels(2)}
                className={`pressable py-2 text-xs ${channels === 2 ? "btn-ink" : "btn-subtle"}`}
              >
                Stereo (2ch)
              </button>
              <button
                type="button"
                aria-pressed={channels === 1}
                onClick={() => setChannels(1)}
                className={`pressable py-2 text-xs ${channels === 1 ? "btn-ink" : "btn-subtle"}`}
              >
                Mono (1ch)
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
              PCM WAV Bit Derinliği
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={bitDepth === 16}
                onClick={() => setBitDepth(16)}
                className={`pressable py-2 text-xs font-mono-code ${bitDepth === 16 ? "btn-ink" : "btn-subtle"}`}
              >
                16-bit PCM
              </button>
              <button
                type="button"
                aria-pressed={bitDepth === 24}
                onClick={() => setBitDepth(24)}
                className={`pressable py-2 text-xs font-mono-code ${bitDepth === 24 ? "btn-ink" : "btn-subtle"}`}
              >
                24-bit PCM
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
              Ses Yüksekliği
            </span>
            <label className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer" style={{ borderColor: "var(--border-hairline)", backgroundColor: "var(--surface-subtle)" }}>
              <input
                type="checkbox"
                checked={normalize}
                onChange={(e) => setNormalize(e.currentTarget.checked)}
              />
              <span>Tepe Normalize (-0.4 dBFS)</span>
            </label>
          </div>
        </div>

        {/* Trim sliders */}
        {meta && (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 border-t pt-4" style={{ borderColor: "var(--border-hairline)" }}>
            <div>
              <label htmlFor="trim-start" className="flex justify-between text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                <span>Başlangıç Kırpma</span>
                <span className="font-mono-code tabular-nums">{trimStart.toFixed(2)} sn</span>
              </label>
              <input
                id="trim-start"
                type="range"
                min={0}
                max={Math.max(0.1, Number((meta.duration - 0.1).toFixed(2)))}
                step={0.05}
                value={trimStart}
                onInput={(e) => {
                  const v = Number(e.currentTarget.value);
                  setTrimStart(Math.min(v, trimEnd - 0.1));
                }}
                className="w-full accent-current"
              />
            </div>

            <div>
              <label htmlFor="trim-end" className="flex justify-between text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                <span>Bitiş Kırpma</span>
                <span className="font-mono-code tabular-nums">{trimEnd.toFixed(2)} sn</span>
              </label>
              <input
                id="trim-end"
                type="range"
                min={0.1}
                max={Number(meta.duration.toFixed(2))}
                step={0.05}
                value={trimEnd}
                onInput={(e) => {
                  const v = Number(e.currentTarget.value);
                  setTrimEnd(Math.max(v, trimStart + 0.1));
                }}
                className="w-full accent-current"
              />
            </div>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={handleProcess}
            disabled={!meta || busy}
            className="pressable btn-ink px-4 py-2 text-xs"
          >
            {busy ? "WAV Kodlanıyor..." : `${bitDepth}-bit PCM WAV Üret`}
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg px-3 py-2 text-xs font-medium"
            style={{ backgroundColor: "var(--accent-err-bg)", color: "var(--accent-err)" }}
          >
            {error}
          </p>
        )}
      </div>

      {/* Exported WAV preview & download */}
      {result && meta && (
        <div className="space-y-4">
          <SavingsBar
            oldBytes={meta.originalBytes}
            newBytes={result.wavBytes.length}
            label={`WAV Çıktısı · ${result.duration.toFixed(2)} sn · ${result.sampleRate / 1000} kHz · ${result.channels === 1 ? "Mono" : "Stereo"}${normalize ? ` · Kazanç ${result.gainDb >= 0 ? "+" : ""}${result.gainDb.toFixed(1)} dB` : ""}`}
          />
          <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-4">
            {previewUrl && (
              <audio controls src={previewUrl} className="h-10 max-w-md flex-1" />
            )}
            <DownloadActionButton
              onClick={() => downloadBytes(result.wavBytes, result.outputName, "audio/wav")}
              label={`İndir (${result.outputName})`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
