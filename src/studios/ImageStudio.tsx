import { useEffect, useRef, useState } from "preact/hooks";
import {
  convertImageFile,
  generateFaviconPwaPack,
  type ConvertedImageResult,
  type ImageTargetFormat,
} from "../engines/imageEngine";
import { createSamplePngFiles, createSampleSvgFile } from "../engines/samples";
import { createZip } from "../engines/zipEngine";
import {
  downloadBlob,
  downloadBytes,
  formatBytes,
  handleCardSpotlight,
  yieldToFrame,
} from "../lib/format";
import { DownloadActionButton } from "../components/ActionButtons";
import { IconSpark, IconTrash, IconUpload } from "../components/Icons";
import { SavingsBar } from "../components/SavingsBar";

interface ImageStudioProps {
  incomingFiles?: File[];
  quickTarget?: string | null;
}

const FORMATS: ImageTargetFormat[] = ["webp", "png", "jpg", "bmp", "svg"];
const SVG_PRESETS = [16, 32, 64, 128, 256, 512, 1024, 2048, 4096];

export default function ImageStudio({
  incomingFiles,
  quickTarget,
}: ImageStudioProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [targetFormat, setTargetFormat] = useState<ImageTargetFormat>("webp");
  const [quality, setQuality] = useState(84);
  const [maxWidth, setMaxWidth] = useState<string>("");
  const [maxHeight, setMaxHeight] = useState<string>("");
  const [exactSize, setExactSize] = useState(false);
  const [preserveTransparency, setPreserveTransparency] = useState(true);
  const [backgroundColor, setBackgroundColor] = useState("#ffffff");
  const [stripExif, setStripExif] = useState(true);
  const [slugifyName, setSlugifyName] = useState(true);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [results, setResults] = useState<ConvertedImageResult[]>([]);
  const [pwaPackInfo, setPwaPackInfo] = useState<{
    zipBytes: Uint8Array;
    files: Array<{ name: string; size: number }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (incomingFiles && incomingFiles.length > 0) {
      setFiles(incomingFiles);
      setResults([]);
      setPwaPackInfo(null);
    }
  }, [incomingFiles]);

  useEffect(() => {
    if (!quickTarget) return;
    const t = quickTarget.toLowerCase();
    if (t === "webp" || t === "png" || t === "jpg" || t === "bmp" || t === "svg") {
      setTargetFormat(t);
    }
  }, [quickTarget]);

  useEffect(() => {
    return () => {
      for (const r of results) URL.revokeObjectURL(r.previewUrl);
    };
  }, [results]);

  const loadSamplePngs = async () => {
    setError(null);
    const samples = await createSamplePngFiles();
    setFiles(samples);
    setResults([]);
    setPwaPackInfo(null);
  };

  const loadSampleSvg = () => {
    setError(null);
    setFiles([createSampleSvgFile()]);
    setTargetFormat("png");
    setMaxWidth("1024");
    setExactSize(true);
    setResults([]);
    setPwaPackInfo(null);
  };

  const runBatchConvert = async () => {
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    setPwaPackInfo(null);
    for (const old of results) URL.revokeObjectURL(old.previewUrl);

    const out: ConvertedImageResult[] = [];
    setProgress({ done: 0, total: files.length });

    try {
      const mw = maxWidth.trim() ? Number(maxWidth) : undefined;
      const mh = maxHeight.trim() ? Number(maxHeight) : undefined;

      for (let i = 0; i < files.length; i++) {
        const res = await convertImageFile(files[i], {
          targetFormat,
          quality,
          maxWidth: mw && Number.isFinite(mw) ? mw : undefined,
          maxHeight: mh && Number.isFinite(mh) ? mh : undefined,
          exactSize,
          preserveTransparency,
          backgroundColor,
          stripExif,
          slugifyName,
        });
        out.push(res);
        setProgress({ done: i + 1, total: files.length });
        if (i % 2 === 1) await yieldToFrame();
      }
      setResults(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Görsel dönüşümü başarısız oldu.");
    } finally {
      setBusy(false);
    }
  };

  const runPwaPack = async () => {
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const pack = await generateFaviconPwaPack(files[0]);
      setPwaPackInfo(pack);
    } catch (e) {
      setError(e instanceof Error ? e.message : "PWA ikon paketi üretilemedi.");
    } finally {
      setBusy(false);
    }
  };

  const downloadAllZip = async () => {
    if (results.length === 0) return;
    const zip = await createZip(
      results.map((r) => ({ name: r.outputName, data: r.bytes })),
      { compress: true }
    );
    downloadBytes(zip, `bozkiredu-gorseller-${targetFormat}.zip`, "application/zip");
  };

  const totalOld = results.reduce((s, r) => s + r.originalBytes, 0);
  const totalNew = results.reduce((s, r) => s + r.outputBytes, 0);

  return (
    <div className="panel-enter space-y-5">
      {/* Toolbar & sample loaders */}
      <div className="surface-card spotlight-card p-5" onMouseMove={handleCardSpotlight}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold" style={{ color: "var(--ink-primary)" }}>
              Görsel ve İkon Motoru
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
              PNG, JPG, WebP, BMP ve SVG toplu dönüşüm · 16–4096px SVG rasterizasyonu · Favicon + PWA paketi
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadSamplePngs}
              className="pressable btn-subtle inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <IconSpark size={14} />
              <span>Örnek 3 PNG Yükle</span>
            </button>
            <button
              type="button"
              onClick={loadSampleSvg}
              className="pressable btn-subtle inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <IconSpark size={14} />
              <span>Örnek SVG Logo</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.svg,.bmp"
              multiple
              className="sr-only"
              aria-label="Görsel dosyaları seç"
              onChange={(e) => {
                const fl = e.currentTarget.files;
                if (fl && fl.length > 0) {
                  setFiles(Array.from(fl).slice(0, 100));
                  setResults([]);
                  setPwaPackInfo(null);
                }
                e.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="pressable btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <IconUpload size={14} />
              <span>Görsel Ekle</span>
            </button>
          </div>
        </div>

        {/* Settings grid */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
              Hedef Format
            </label>
            <div className="grid grid-cols-5 gap-1">
              {FORMATS.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setTargetFormat(fmt)}
                  aria-pressed={targetFormat === fmt}
                  className={`pressable py-1.5 text-xs font-mono-code uppercase ${
                    targetFormat === fmt ? "btn-ink" : "btn-subtle"
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="img-quality"
              className="flex items-center justify-between text-xs font-semibold mb-1.5"
              style={{ color: "var(--ink-secondary)" }}
            >
              <span>Sıkıştırma Kalitesi</span>
              <span className="font-mono-code tabular-nums">%{quality}</span>
            </label>
            <input
              id="img-quality"
              type="range"
              min={10}
              max={100}
              value={quality}
              onInput={(e) => setQuality(Number(e.currentTarget.value))}
              className="w-full accent-current"
              disabled={targetFormat === "png" || targetFormat === "bmp" || targetFormat === "svg"}
            />
          </div>

          <div>
            <label htmlFor="img-maxw" className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
              Genişlik / Yükseklik (px)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="img-maxw"
                type="number"
                min={16}
                max={4096}
                placeholder="Maks G"
                value={maxWidth}
                onInput={(e) => setMaxWidth(e.currentTarget.value)}
                className="field-input font-mono-code text-xs"
              />
              <span aria-hidden="true" style={{ color: "var(--ink-muted)" }}>×</span>
              <input
                aria-label="Maksimum yükseklik piksel"
                type="number"
                min={16}
                max={4096}
                placeholder="Maks Y"
                value={maxHeight}
                onInput={(e) => setMaxHeight(e.currentTarget.value)}
                className="field-input font-mono-code text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="img-bg" className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
              Şeffaflık ve Dolgu
            </label>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={preserveTransparency}
                  onChange={(e) => setPreserveTransparency(e.currentTarget.checked)}
                />
                <span>Şeffaflığı koru</span>
              </label>
              <input
                id="img-bg"
                type="color"
                value={backgroundColor}
                onInput={(e) => setBackgroundColor(e.currentTarget.value)}
                aria-label="Arka plan dolgu rengi"
                className="h-8 w-10 rounded border cursor-pointer"
                style={{ borderColor: "var(--border-hairline)" }}
              />
            </div>
          </div>
        </div>

        {/* SVG quick raster presets & toggles */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3.5" style={{ borderColor: "var(--border-hairline)" }}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium mr-1" style={{ color: "var(--ink-muted)" }}>
              SVG / Piksel Hızlı Boyut:
            </span>
            {SVG_PRESETS.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => {
                  setMaxWidth(String(sz));
                  setMaxHeight(String(sz));
                  setExactSize(true);
                }}
                className="pressable btn-subtle px-2 py-0.5 font-mono-code text-[11px]"
              >
                {sz}px
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={stripExif}
                onChange={(e) => setStripExif(e.currentTarget.checked)}
              />
              <span>EXIF gizli verisini temizle</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={slugifyName}
                onChange={(e) => setSlugifyName(e.currentTarget.checked)}
              />
              <span>Dosya adını slugla</span>
            </label>
          </div>
        </div>

        {/* Queue & primary CTA */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-mono-code tabular-nums" style={{ color: "var(--ink-secondary)" }}>
            {files.length === 0
              ? "Henüz görsel seçilmedi. Üstten örnek yükleyin veya ekranın herhangi bir yerine sürükleyin."
              : `${files.length} görsel kuyrukta (${formatBytes(files.reduce((s, f) => s + f.size, 0))})`}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {files.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFiles([]);
                  setResults([]);
                  setPwaPackInfo(null);
                }}
                className="pressable btn-subtle inline-flex items-center gap-1.5 px-3 py-2 text-xs"
              >
                <IconTrash size={14} />
                <span>Temizle</span>
              </button>
            )}
            <button
              type="button"
              onClick={runPwaPack}
              disabled={busy || files.length === 0}
              className="pressable btn-outline px-3.5 py-2 text-xs"
            >
              Favicon + PWA İkon Paketi Üret
            </button>
            <button
              type="button"
              onClick={runBatchConvert}
              disabled={busy || files.length === 0}
              className="pressable btn-ink px-4 py-2 text-xs"
            >
              {busy
                ? `İşleniyor (${progress.done}/${progress.total})...`
                : `Toplu Dönüştür (${targetFormat.toUpperCase()})`}
            </button>
          </div>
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

      {/* PWA Pack Output */}
      {pwaPackInfo && (
        <div className="surface-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
                Favicon + PWA İkon Paketi Hazır
              </h3>
              <p className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                Çoklu boyutlu binary <code>favicon.ico</code> + 16/32/180/192/512 PNG + <code>manifest.webmanifest</code> + HTML etiketi
              </p>
            </div>
            <DownloadActionButton
              onClick={() =>
                downloadBytes(pwaPackInfo.zipBytes, "bozkiredu-pwa-favicon-paketi.zip", "application/zip")
              }
              label={`ZIP İndir (${formatBytes(pwaPackInfo.zipBytes.length)})`}
            />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {pwaPackInfo.files.map((f) => (
              <div
                key={f.name}
                className="rounded-lg border px-2.5 py-2 font-mono-code text-[11px]"
                style={{
                  borderColor: "var(--border-hairline)",
                  backgroundColor: "var(--surface-subtle)",
                }}
              >
                <div className="truncate font-semibold" style={{ color: "var(--ink-primary)" }}>
                  {f.name}
                </div>
                <div className="tabular-nums mt-0.5" style={{ color: "var(--ink-muted)" }}>
                  {formatBytes(f.size)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Batch Results */}
      {results.length > 0 && (
        <div className="space-y-4">
          <SavingsBar
            oldBytes={totalOld}
            newBytes={totalNew}
            label={`Toplu Dönüşüm Özeti (${results.length} dosya)`}
          />

          <div className="flex justify-end">
            <DownloadActionButton
              onClick={downloadAllZip}
              label={`Tümünü Tek ZIP Olarak İndir (${results.length} dosya)`}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {results.map((r) => (
              <article
                key={r.outputName}
                className="surface-card spotlight-card p-3.5 flex flex-col justify-between gap-3"
                onMouseMove={handleCardSpotlight}
              >
                <div className="flex items-start gap-3">
                  <img
                    src={r.previewUrl}
                    alt={r.outputName}
                    width={56}
                    height={56}
                    className="h-14 w-14 shrink-0 rounded-lg border object-cover"
                    style={{
                      borderColor: "var(--border-hairline)",
                      backgroundColor: "var(--surface-subtle)",
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate text-xs font-bold font-mono-code"
                      title={r.outputName}
                      style={{ color: "var(--ink-primary)" }}
                    >
                      {r.outputName}
                    </div>
                    <div className="mt-1 text-[11px] font-mono-code tabular-nums" style={{ color: "var(--ink-muted)" }}>
                      {r.width}×{r.height}px · {formatBytes(r.originalBytes)} → {formatBytes(r.outputBytes)}
                    </div>
                  </div>
                </div>
                <div className="flex justify-end">
                  <DownloadActionButton
                    onClick={() => downloadBlob(r.blob, r.outputName)}
                    label="İndir"
                    className="btn-subtle px-3 py-1.5 text-xs"
                  />
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
