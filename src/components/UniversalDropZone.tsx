import { useEffect, useRef, useState } from "preact/hooks";
import {
  inspectFileHeader,
  type DetectionResult,
  type StudioTab,
} from "../engines/magicBytes";
import { formatBytes, handleCardSpotlight } from "../lib/format";
import { IconUpload, IconX } from "./Icons";

export interface DetectedDroppedFile {
  id: string;
  file: File;
  detection: DetectionResult;
}

interface UniversalDropZoneProps {
  detectedFiles: DetectedDroppedFile[];
  onFilesDetected: (items: DetectedDroppedFile[], autoRouteTab: StudioTab) => void;
  onQuickTargetSelect: (tab: StudioTab, targetLabel: string) => void;
  onClearDetected: () => void;
}

export function UniversalDropZone({
  detectedFiles,
  onFilesDetected,
  onQuickTargetSelect,
  onClearDetected,
}: UniversalDropZoneProps) {
  const [dragging, setDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const ingestFileList = async (list: FileList | File[]) => {
    const arr = Array.from(list).slice(0, 100);
    if (arr.length === 0) return;

    const results: DetectedDroppedFile[] = [];
    for (let i = 0; i < arr.length; i++) {
      const file = arr[i];
      const detection = await inspectFileHeader(file);
      results.push({
        id: `${Date.now()}-${i}-${file.name}`,
        file,
        detection,
      });
    }

    const firstTab = results[0].detection.recommendedTab;
    onFilesDetected(results, firstTab);
  };

  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes("Files")) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setDragging(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes("Files")) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };

    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setDragging(false);
    };

    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = 0;
      setDragging(false);
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        void ingestFileList(e.dataTransfer.files);
      }
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [onFilesDetected]);

  const first = detectedFiles[0];

  return (
    <>
      {/* Full-viewport magnetic vacuum drop overlay */}
      <div
        className="drop-overlay"
        data-open={String(dragging)}
        aria-hidden={!dragging}
      >
        <span className="vacuum-ring vacuum-ring-1" />
        <span className="vacuum-ring vacuum-ring-2" />
        <span className="vacuum-ring vacuum-ring-3" />
        <div
          className="panel-frame relative z-10 mx-4 max-w-md px-8 py-7 text-center"
          style={{ borderColor: "var(--border-strong)", borderWidth: "2px" }}
        >
          <div
            className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl"
            style={{ backgroundColor: "var(--inv-bg)", color: "var(--inv-ink)" }}
          >
            <IconUpload size={22} />
          </div>
          <p className="text-lg font-bold" style={{ color: "var(--ink-primary)" }}>
            Dosyaları buraya bırakın
          </p>
          <p className="mt-1 text-sm" style={{ color: "var(--ink-secondary)" }}>
            1 ile 100 dosya arası sihirli bayt başlığından anında tanınır ve
            sunucuya yüklenmeden yerelde hazırlanır.
          </p>
        </div>
      </div>

      {/* Compact always-ready universal drop strip */}
      <section
        aria-label="Evrensel dosya bırakma ve otomatik format algılama"
        className="surface-card spotlight-card p-4 sm:p-5"
        onMouseMove={handleCardSpotlight}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--surface-subtle)",
                color: "var(--ink-primary)",
              }}
            >
              <IconUpload size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
                Evrensel Sürükle-Bırak ve Sihirli Bayt Algılama
              </h2>
              <p className="mt-0.5 text-xs" style={{ color: "var(--ink-secondary)" }}>
                Ekranın herhangi bir yerine 1–100 dosya bırakın; PNG, JPG, WebP, SVG,
                CSV, JSON, YAML, WAV, MP3, ZIP veya PDF anında tanınır.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={inputRef}
              type="file"
              multiple
              aria-label="Bilgisayardan dosya seç"
              className="sr-only"
              onChange={(e) => {
                const fl = e.currentTarget.files;
                if (fl && fl.length > 0) void ingestFileList(fl);
                e.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="pressable btn-ink px-4 py-2 text-xs"
            >
              Dosya Seç (1–100)
            </button>
          </div>
        </div>

        {/* Detected magic-byte ribbon */}
        {first && (
          <div
            className="mt-4 rounded-xl border p-3.5"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface-subtle)",
            }}
            role="status"
            aria-live="polite"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  key={first.id}
                  className="magic-badge-enter inline-flex items-center rounded-md px-2.5 py-1 font-mono-code text-xs font-extrabold tracking-wide"
                  style={{
                    backgroundColor: "var(--inv-bg)",
                    color: "var(--inv-ink)",
                  }}
                >
                  {first.detection.badge}
                </span>
                <span className="text-xs font-semibold" style={{ color: "var(--ink-primary)" }}>
                  {detectedFiles.length === 1
                    ? first.file.name
                    : `${detectedFiles.length} dosya algılandı (${first.file.name} ve ${detectedFiles.length - 1} diğer)`}
                </span>
                <span
                  className="font-mono-code text-[11px] tabular-nums"
                  style={{ color: "var(--ink-muted)" }}
                >
                  {formatBytes(
                    detectedFiles.reduce((s, x) => s + x.file.size, 0)
                  )}
                </span>
                {first.detection.hexSignature && (
                  <span
                    className="hidden md:inline-block rounded border px-1.5 py-0.5 font-mono-code text-[10px]"
                    style={{
                      borderColor: "var(--border-hairline)",
                      color: "var(--ink-muted)",
                    }}
                    title="Dosyanın ilk 8 baytı (sihirli bayt başlığı)"
                  >
                    HEX: {first.detection.hexSignature}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={onClearDetected}
                aria-label="Algılanan dosya şeridini temizle"
                className="pressable btn-subtle inline-flex h-7 w-7 items-center justify-center p-0"
              >
                <IconX size={13} />
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium" style={{ color: "var(--ink-secondary)" }}>
                Tek tıkla hedef:
              </span>
              {first.detection.targets.map((target) => (
                <button
                  key={target}
                  type="button"
                  onClick={() =>
                    onQuickTargetSelect(first.detection.recommendedTab, target)
                  }
                  className="pressable btn-outline px-2.5 py-1 text-[11px]"
                >
                  {target}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </>
  );
}
