import { useEffect, useRef, useState } from "preact/hooks";
import {
  deleteCustomRecipe,
  loadSavedRecipes,
  runPipelineRecipe,
  saveCustomRecipe,
  type PipelineRecipe,
  type PipelineRunResult,
} from "../engines/pipelineEngine";
import { createSampleCsvFile, createSamplePngFiles } from "../engines/samples";
import { downloadBytes, formatBytes, handleCardSpotlight } from "../lib/format";
import { DownloadActionButton } from "../components/ActionButtons";
import {
  IconCheck,
  IconPlay,
  IconPlus,
  IconSpark,
  IconTrash,
  IconUpload,
} from "../components/Icons";
import { SavingsBar } from "../components/SavingsBar";

interface PipelineStudioProps {
  incomingFiles?: File[];
}

type NodeState = "idle" | "running" | "done";

export default function PipelineStudio({ incomingFiles }: PipelineStudioProps) {
  const [recipes, setRecipes] = useState<PipelineRecipe[]>(() => loadSavedRecipes());
  const [activeId, setActiveId] = useState<string>(recipes[0].id);
  const [files, setFiles] = useState<File[]>([]);
  const [stepStates, setStepStates] = useState<Record<number, NodeState>>({});
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<PipelineRunResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Custom recipe builder state
  const [creating, setCreating] = useState(false);
  const [customName, setCustomName] = useState("Özel Web Optimizasyonum");
  const [customMaxW, setCustomMaxW] = useState(1400);
  const [customFmt, setCustomFmt] = useState<"webp" | "jpg" | "png">("webp");
  const [customQuality, setCustomQuality] = useState(80);
  const [customSlug, setCustomSlug] = useState(true);

  const fileRef = useRef<HTMLInputElement>(null);

  const activeRecipe =
    recipes.find((r) => r.id === activeId) ?? recipes[0];

  useEffect(() => {
    if (incomingFiles && incomingFiles.length > 0) {
      setFiles(incomingFiles);
      setRunResult(null);
      setStepStates({});
    }
  }, [incomingFiles]);

  const handleLoadSamples = async () => {
    setError(null);
    setRunResult(null);
    setStepStates({});
    if (activeRecipe.domain === "image") {
      setFiles(await createSamplePngFiles());
    } else {
      setFiles([createSampleCsvFile()]);
    }
  };

  const handleRun = async () => {
    if (files.length === 0) return;
    setRunning(true);
    setError(null);
    setRunResult(null);
    setStepStates({});
    try {
      const res = await runPipelineRecipe(activeRecipe, files, (idx, st) => {
        setStepStates((prev) => ({ ...prev, [idx]: st }));
      });
      setRunResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Boru hattı çalıştırılamadı.");
    } finally {
      setRunning(false);
    }
  };

  const handleSaveCustom = () => {
    const id = `custom-${Date.now()}`;
    const recipe: PipelineRecipe = {
      id,
      name: customName.trim() || "Özel Boru Hattı",
      description: `Maks ${customMaxW}px · EXIF Temizle · %${customQuality} ${customFmt.toUpperCase()} · ${customSlug ? "Slugla · " : ""}ZIP Paketle`,
      domain: "image",
      builtin: false,
      steps: [
        { id: "c1", label: "Ölçekle", detail: `Maks ${customMaxW}px`, kind: "resize", enabled: true, param: customMaxW },
        { id: "c2", label: "EXIF Temizle", detail: "Meta veri sil", kind: "strip-exif", enabled: true },
        {
          id: "c3",
          label: `${customFmt.toUpperCase()} Dönüştür`,
          detail: `Kalite %${customQuality}`,
          kind: "convert-image",
          enabled: true,
          param: `${customFmt}:${customQuality}`,
        },
        { id: "c4", label: "Slugla", detail: "Türkçe küçük harf", kind: "slugify", enabled: customSlug },
        { id: "c5", label: "ZIP Paketle", detail: "Tek arşiv indir", kind: "zip-pack", enabled: true },
      ],
    };
    const next = saveCustomRecipe(recipe);
    setRecipes(next);
    setActiveId(id);
    setCreating(false);
    setStepStates({});
    setRunResult(null);
  };

  const activeSteps = activeRecipe.steps.filter((s) => s.enabled);

  return (
    <div className="panel-enter space-y-5">
      {/* Recipe selector header */}
      <div className="surface-card spotlight-card p-5" onMouseMove={handleCardSpotlight}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold" style={{ color: "var(--ink-primary)" }}>
              Zincirleme Dönüşüm Boru Hattı (Batch Pipeline)
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
              Tek adımla sınırlı kalmayın: çok adımlı hazır tarifleri çalıştırın veya kendi tarayıcı içi boru hattınızı kaydedin
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="pressable btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <IconPlus size={14} />
            <span>{creating ? "Vazgeç" : "Yeni Tarif Oluştur"}</span>
          </button>
        </div>

        {/* Custom Recipe Builder */}
        {creating && (
          <div
            className="mt-4 rounded-xl border p-4 space-y-3"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface-subtle)",
            }}
          >
            <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: "var(--ink-primary)" }}>
              Kaydedilebilir Özel Görsel Boru Hattı
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label htmlFor="rcp-name" className="block text-[11px] font-semibold mb-1">Tarif Adı</label>
                <input
                  id="rcp-name"
                  type="text"
                  value={customName}
                  onInput={(e) => setCustomName(e.currentTarget.value)}
                  className="field-input text-xs"
                />
              </div>
              <div>
                <label htmlFor="rcp-maxw" className="block text-[11px] font-semibold mb-1">Maks Genişlik (px)</label>
                <input
                  id="rcp-maxw"
                  type="number"
                  min={200}
                  max={4096}
                  value={customMaxW}
                  onInput={(e) => setCustomMaxW(Number(e.currentTarget.value))}
                  className="field-input font-mono-code text-xs"
                />
              </div>
              <div>
                <label htmlFor="rcp-fmt" className="block text-[11px] font-semibold mb-1">Hedef Format</label>
                <select
                  id="rcp-fmt"
                  value={customFmt}
                  onChange={(e) => setCustomFmt(e.currentTarget.value as "webp" | "jpg" | "png")}
                  className="field-input font-mono-code text-xs"
                >
                  <option value="webp">WebP</option>
                  <option value="jpg">JPG</option>
                  <option value="png">PNG</option>
                </select>
              </div>
              <div>
                <label htmlFor="rcp-q" className="block text-[11px] font-semibold mb-1">Kalite (%{customQuality})</label>
                <input
                  id="rcp-q"
                  type="range"
                  min={40}
                  max={100}
                  value={customQuality}
                  onInput={(e) => setCustomQuality(Number(e.currentTarget.value))}
                  className="w-full accent-current mt-2"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={customSlug}
                  onChange={(e) => setCustomSlug(e.currentTarget.checked)}
                />
                <span>Türkçe karakterden temizlenmiş slug dosya adı uygula</span>
              </label>
              <button
                type="button"
                onClick={handleSaveCustom}
                className="pressable btn-ink px-4 py-1.5 text-xs"
              >
                Tarifi Tarayıcıya Kaydet
              </button>
            </div>
          </div>
        )}

        {/* Recipe cards */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {recipes.map((r) => {
            const active = r.id === activeRecipe.id;
            return (
              <div
                key={r.id}
                className="surface-card p-3.5 flex flex-col justify-between gap-2"
                style={{
                  borderColor: active ? "var(--border-strong)" : "var(--border-hairline)",
                  backgroundColor: active ? "var(--surface-subtle)" : "var(--surface-page)",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveId(r.id);
                    setStepStates({});
                    setRunResult(null);
                    setError(null);
                  }}
                  className="text-left bg-transparent border-0 p-0 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
                      {r.name}
                    </span>
                    <span
                      className="rounded px-1.5 py-0.5 font-mono-code text-[10px] font-semibold uppercase"
                      style={{
                        backgroundColor: active ? "var(--inv-bg)" : "var(--surface-elevated)",
                        color: active ? "var(--inv-ink)" : "var(--ink-secondary)",
                      }}
                    >
                      {r.domain === "image" ? "Görsel" : "Veri"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
                    {r.description}
                  </p>
                </button>
                {!r.builtin && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const next = deleteCustomRecipe(r.id);
                        setRecipes(next);
                        setActiveId(next[0].id);
                      }}
                      className="pressable btn-subtle inline-flex items-center gap-1 px-2 py-0.5 text-[10px]"
                    >
                      <IconTrash size={11} />
                      <span>Sil</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Cinematic SVG Pipeline Node Flow */}
      <div className="surface-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
              Aktif Boru Hattı Akışı · {activeRecipe.name}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
              Her adım düğümü sırayla çalışır; tamamlanan düğümler onay rozetine dönüşür.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSamples}
              className="pressable btn-subtle inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <IconSpark size={14} />
              <span>
                {activeRecipe.domain === "image"
                  ? "Örnek 3 Fotoğraf Yükle"
                  : "Örnek CSV Yükle"}
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={activeRecipe.domain === "image" ? "image/*,.svg" : ".csv,.json,.yaml,.yml,.tsv,.xml"}
              className="sr-only"
              aria-label="Boru hattı için dosya seç"
              onChange={(e) => {
                if (e.currentTarget.files) {
                  setFiles(Array.from(e.currentTarget.files).slice(0, 100));
                  setRunResult(null);
                  setStepStates({});
                }
                e.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="pressable btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <IconUpload size={14} />
              <span>Dosya Seç</span>
            </button>
          </div>
        </div>

        {/* Visual nodes + SVG glowing data pulse wires */}
        <div className="overflow-x-auto pb-2 thin-scroll">
          <div className="flex items-center min-w-max gap-0 py-2">
            {activeSteps.map((step, idx) => {
              const st = stepStates[idx] ?? "idle";
              const isDone = st === "done";
              const isRunning = st === "running";
              const nextFlowing = isRunning || (running && isDone && stepStates[idx + 1] === "running");

              return (
                <div key={step.id} className="flex items-center">
                  <div
                    className={`rounded-xl border px-4 py-3 min-w-[148px] transition-colors ${
                      isDone ? "pipeline-node-done" : ""
                    }`}
                    style={{
                      borderColor: isDone
                        ? "var(--accent-ok)"
                        : isRunning
                          ? "var(--border-strong)"
                          : "var(--border-hairline)",
                      backgroundColor: isDone
                        ? "var(--accent-ok-bg)"
                        : isRunning
                          ? "var(--surface-elevated)"
                          : "var(--surface-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-full font-mono-code text-[11px] font-bold"
                        style={{
                          backgroundColor: isDone
                            ? "var(--accent-ok)"
                            : isRunning
                              ? "var(--inv-bg)"
                              : "var(--surface-page)",
                          color: isDone
                            ? "#ffffff"
                            : isRunning
                              ? "var(--inv-ink)"
                              : "var(--ink-secondary)",
                          border: isDone || isRunning ? "none" : "1px solid var(--border-hairline)",
                        }}
                      >
                        {isDone ? <IconCheck size={13} /> : idx + 1}
                      </span>
                      <span className="font-mono-code text-[10px] uppercase" style={{ color: "var(--ink-muted)" }}>
                        {isDone ? "Tamam" : isRunning ? "Aktif" : "Hazır"}
                      </span>
                    </div>
                    <div className="mt-2 text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
                      {step.label}
                    </div>
                    <div className="text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                      {step.detail}
                    </div>
                  </div>

                  {/* SVG Connector wire with luminous data pulse */}
                  {idx < activeSteps.length - 1 && (
                    <svg
                      width="46"
                      height="24"
                      viewBox="0 0 46 24"
                      aria-hidden="true"
                      className="shrink-0"
                    >
                      <line
                        x1="2"
                        y1="12"
                        x2="44"
                        y2="12"
                        stroke="var(--border-hairline)"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <line
                        x1="2"
                        y1="12"
                        x2="44"
                        y2="12"
                        stroke={isDone ? "var(--accent-ok)" : "var(--border-strong)"}
                        strokeWidth="3"
                        strokeLinecap="round"
                        className="pipeline-wire-pulse"
                        data-flowing={String(nextFlowing)}
                      />
                      {isDone && !running && (
                        <line
                          x1="2"
                          y1="12"
                          x2="44"
                          y2="12"
                          stroke="var(--accent-ok)"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                      )}
                    </svg>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Run controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4" style={{ borderColor: "var(--border-hairline)" }}>
          <div className="text-xs font-mono-code tabular-nums" style={{ color: "var(--ink-secondary)" }}>
            {files.length === 0
              ? "Örnek yükleyin veya 1–100 dosya seçin."
              : `${files.length} dosya boru hattına hazır (${formatBytes(files.reduce((s, f) => s + f.size, 0))})`}
          </div>
          <button
            type="button"
            onClick={handleRun}
            disabled={running || files.length === 0}
            className="pressable btn-ink inline-flex items-center gap-2 px-5 py-2.5 text-xs"
          >
            <IconPlay size={14} />
            <span>{running ? "Boru Hattı Çalışıyor..." : "Boru Hattını Çalıştır"}</span>
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg px-3 py-2 text-xs font-medium"
            style={{ backgroundColor: "var(--accent-err-bg)", color: "var(--accent-err)" }}
          >
            {error}
          </p>
        )}
      </div>

      {/* Pipeline Output & Savings */}
      {runResult && (
        <div className="space-y-4">
          <SavingsBar
            oldBytes={runResult.originalBytes}
            newBytes={runResult.outputBytes}
            label={`Boru Hattı Çıktısı · ${runResult.fileCount} dosya ZIP içinde`}
          />
          <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-bold font-mono-code" style={{ color: "var(--ink-primary)" }}>
                {runResult.zipName}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {runResult.entries.slice(0, 6).map((e) => (
                  <span
                    key={e.name}
                    className="rounded border px-2 py-0.5 font-mono-code text-[11px]"
                    style={{
                      borderColor: "var(--border-hairline)",
                      backgroundColor: "var(--surface-subtle)",
                      color: "var(--ink-secondary)",
                    }}
                  >
                    {e.name} ({formatBytes(e.outputBytes)})
                  </span>
                ))}
              </div>
            </div>
            <DownloadActionButton
              onClick={() =>
                downloadBytes(runResult.zipBytes, runResult.zipName, "application/zip")
              }
              label={`ZIP İndir (${formatBytes(runResult.outputBytes)})`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
