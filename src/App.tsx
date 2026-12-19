import type { ComponentType } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import type { StudioTab } from "./engines/magicBytes";
import {
  applyLowRamMode,
  applyThemeWithTransition,
  getPresetMeta,
  readInitialPreset,
  readLowRamMode,
  type ThemePresetId,
} from "./lib/theme";
import { handleCardSpotlight } from "./lib/format";
import {
  IconArchive,
  IconAudio,
  IconCode,
  IconImage,
  IconPipeline,
  IconTable,
} from "./components/Icons";
import { TopBar } from "./components/TopBar";
import {
  UniversalDropZone,
  type DetectedDroppedFile,
} from "./components/UniversalDropZone";

interface StudioProps {
  incomingFiles?: File[];
  quickTarget?: string | null;
}

const STUDIO_LOADERS: Record<
  StudioTab,
  () => Promise<{ default: ComponentType<StudioProps> }>
> = {
  image: () => import("./studios/ImageStudio"),
  data: () => import("./studios/DataStudio"),
  audio: () => import("./studios/AudioStudio"),
  doc: () => import("./studios/DocArchiveStudio"),
  dev: () => import("./studios/DevStudio"),
  pipeline: () => import("./studios/PipelineStudio"),
};

const studioCache = new Map<StudioTab, ComponentType<StudioProps>>();

const TABS: Array<{
  id: StudioTab;
  label: string;
  shortLabel: string;
  icon: ComponentType<{ size?: number }>;
}> = [
  { id: "image", label: "Görsel ve İkon", shortLabel: "Görsel", icon: IconImage },
  { id: "data", label: "Veri ve Tablo", shortLabel: "Veri", icon: IconTable },
  { id: "audio", label: "Ses ve Dalga", shortLabel: "Ses", icon: IconAudio },
  { id: "doc", label: "Doküman ve Arşiv", shortLabel: "Doküman", icon: IconArchive },
  { id: "dev", label: "Geliştirici", shortLabel: "Geliştirici", icon: IconCode },
  { id: "pipeline", label: "Boru Hattı", shortLabel: "Boru Hattı", icon: IconPipeline },
];

export function App() {
  const [preset, setPreset] = useState<ThemePresetId>(() => readInitialPreset());
  const [lowRam, setLowRam] = useState<boolean>(() => readLowRamMode());
  const [activeTab, setActiveTab] = useState<StudioTab>("image");
  const [LoadedStudio, setLoadedStudio] = useState<ComponentType<StudioProps> | null>(
    () => studioCache.get("image") ?? null
  );
  const [loadingTab, setLoadingTab] = useState(false);

  const [detectedFiles, setDetectedFiles] = useState<DetectedDroppedFile[]>([]);
  const [studioFiles, setStudioFiles] = useState<File[] | undefined>(undefined);
  const [quickTarget, setQuickTarget] = useState<string | null>(null);

  const tabListRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pillStyle, setPillStyle] = useState<{ x: number; scaleX: number; ready: boolean }>({
    x: 0,
    scaleX: 1,
    ready: false,
  });

  const themeMeta = getPresetMeta(preset);

  // Lazy load active studio chunk only when needed
  useEffect(() => {
    const cached = studioCache.get(activeTab);
    if (cached) {
      setLoadedStudio(() => cached);
      setLoadingTab(false);
      return;
    }
    let cancelled = false;
    setLoadingTab(true);
    STUDIO_LOADERS[activeTab]()
      .then((mod) => {
        studioCache.set(activeTab, mod.default);
        if (!cancelled) {
          setLoadedStudio(() => mod.default);
          setLoadingTab(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingTab(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  // Measure active tab once per change / resize -> GPU transform only (zero layout animation)
  const syncPillPosition = useCallback(() => {
    const btn = tabRefs.current[activeTab];
    const container = tabListRef.current;
    if (!btn || !container) return;
    const x = btn.offsetLeft;
    const w = btn.offsetWidth;
    if (w > 0) {
      setPillStyle({ x, scaleX: w / 100, ready: true });
    }
  }, [activeTab]);

  useEffect(() => {
    syncPillPosition();
    window.addEventListener("resize", syncPillPosition);
    return () => window.removeEventListener("resize", syncPillPosition);
  }, [syncPillPosition]);

  const handleSelectPreset = useCallback(
    (nextId: ThemePresetId, origin?: { x: number; y: number }) => {
      const meta = applyThemeWithTransition(nextId, origin);
      setPreset(meta.id);
    },
    []
  );

  const handleToggleTheme = useCallback(
    (origin?: { x: number; y: number }) => {
      const next: ThemePresetId =
        themeMeta.mode === "dark" ? "bw-light" : "bw-dark";
      handleSelectPreset(next, origin);
    },
    [themeMeta.mode, handleSelectPreset]
  );

  const handleToggleLowRam = useCallback(() => {
    setLowRam((prev) => {
      const next = !prev;
      applyLowRamMode(next);
      return next;
    });
  }, []);

  const handleFilesDetected = useCallback(
    (items: DetectedDroppedFile[], autoRouteTab: StudioTab) => {
      setDetectedFiles(items);
      setStudioFiles(items.map((x) => x.file));
      setQuickTarget(null);
      setActiveTab(autoRouteTab);
    },
    []
  );

  const handleQuickTarget = useCallback((tab: StudioTab, targetLabel: string) => {
    setQuickTarget(targetLabel);
    setActiveTab(tab);
    document.getElementById("calisma-alani")?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const onTabKeyDown = (e: KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const targetTab = TABS[nextIdx].id;
      setActiveTab(targetTab);
      tabRefs.current[targetTab]?.focus();
    }
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <a href="#calisma-alani" className="skip-link">
        Çalışma istasyonuna atla
      </a>

      <TopBar
        preset={preset}
        resolvedTheme={themeMeta.mode}
        lowRam={lowRam}
        onSelectPreset={handleSelectPreset}
        onToggleTheme={handleToggleTheme}
        onToggleLowRam={handleToggleLowRam}
        onScrollHome={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 space-y-6">
        {/* Compact Editorial Hero */}
        <section aria-labelledby="hero-title" className="space-y-4">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8 space-y-2.5">
              <div className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium" style={{ borderColor: "var(--border-hairline)", backgroundColor: "var(--surface-subtle)", color: "var(--ink-secondary)" }}>
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: "var(--accent-ok)" }} aria-hidden="true" />
                <span>KonPLR · donusturucu.bozkiredu.org · Çevrimdışı PWA · MIT</span>
              </div>
              <h1
                id="hero-title"
                className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-[1.12]"
                style={{ color: "var(--ink-primary)" }}
              >
                Dosyalarınızı sunucuya yüklemeden tarayıcı içinde dönüştürün.
              </h1>
              <p
                className="max-w-2xl text-sm sm:text-base"
                style={{ color: "var(--ink-secondary)" }}
              >
                Görsel, veri tablosu, ses, doküman, ZIP arşivi ve geliştirici araçları için ücretsiz,
                reklamsız ve dosya kotası olmayan yerel iş istasyonu.
              </p>
            </div>

            <div className="lg:col-span-4 grid grid-cols-3 gap-2">
              {[
                ["0 B", "Ağ aktarımı"],
                ["5 + 1", "Motor ve hat"],
                ["100", "Toplu dosya"],
              ].map(([val, lbl]) => (
                <div
                  key={lbl}
                  className="surface-card spotlight-card p-3 text-center"
                  onMouseMove={handleCardSpotlight}
                >
                  <div className="font-mono-code text-lg font-extrabold tabular-nums" style={{ color: "var(--ink-primary)" }}>
                    {val}
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    {lbl}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Universal Drop Zone + Magic Byte Detector */}
        <UniversalDropZone
          detectedFiles={detectedFiles}
          onFilesDetected={handleFilesDetected}
          onQuickTargetSelect={handleQuickTarget}
          onClearDetected={() => setDetectedFiles([])}
        />

        {/* Shared Sliding Pill Tab Bar */}
        <section id="calisma-alani" aria-label="Dönüştürme stüdyoları" className="space-y-5">
          <div className="overflow-x-auto pb-1 thin-scroll">
            <div
              ref={tabListRef}
              role="tablist"
              aria-label="Dönüştürme motoru sekmeleri"
              className="relative inline-flex min-w-full sm:min-w-0 items-center gap-1 rounded-xl border p-1"
              style={{
                borderColor: "var(--border-hairline)",
                backgroundColor: "var(--surface-subtle)",
              }}
            >
              {/* GPU-composited sliding active pill */}
              <span
                aria-hidden="true"
                className="tab-pill-indicator"
                style={{
                  width: "100px",
                  opacity: pillStyle.ready ? 1 : 0,
                  transform: `translate3d(${pillStyle.x}px, 0, 0) scaleX(${pillStyle.scaleX})`,
                }}
              />

              {TABS.map((t, idx) => {
                const active = activeTab === t.id;
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    ref={(el) => {
                      tabRefs.current[t.id] = el;
                    }}
                    id={`tab-${t.id}`}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    aria-controls={`panel-${t.id}`}
                    tabIndex={active ? 0 : -1}
                    onClick={() => setActiveTab(t.id)}
                    onKeyDown={(e) => onTabKeyDown(e, idx)}
                    className="relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border-0 bg-transparent px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors"
                    style={{
                      color: active ? "var(--inv-ink)" : "var(--ink-secondary)",
                    }}
                  >
                    <Icon size={15} />
                    <span className="hidden md:inline">{t.label}</span>
                    <span className="md:hidden">{t.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Lazy Studio Panel */}
          <div
            id={`panel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`tab-${activeTab}`}
          >
            {loadingTab || !LoadedStudio ? (
              <div
                role="status"
                aria-busy="true"
                className="surface-card p-8 space-y-3"
              >
                <div className="h-5 w-48 rounded" style={{ backgroundColor: "var(--surface-elevated)" }} />
                <div className="h-24 w-full rounded-xl" style={{ backgroundColor: "var(--surface-subtle)" }} />
                <p className="text-xs font-mono-code" style={{ color: "var(--ink-muted)" }}>
                  Yerel motor modülü yükleniyor...
                </p>
              </div>
            ) : (
              <LoadedStudio
                incomingFiles={studioFiles}
                quickTarget={quickTarget}
              />
            )}
          </div>
        </section>
      </main>

      <footer
        className="mt-10 border-t py-6"
        style={{
          borderColor: "var(--border-hairline)",
          backgroundColor: "var(--surface-subtle)",
        }}
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div style={{ color: "var(--ink-secondary)" }}>
            <strong style={{ color: "var(--ink-primary)" }}>KonPLR</strong> (BozkırEdu) · Geliştirici:{" "}
            Deniz Çınar Güven (BozkırAI / BozkırEdu) · MIT Lisansı
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono-code" style={{ color: "var(--ink-muted)" }}>
            <span>Dış ağ isteği: 0</span>
            <a
              href="https://mtal.bozkiredu.org"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
              style={{ color: "var(--ink-secondary)" }}
            >
              mtal.bozkiredu.org
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
