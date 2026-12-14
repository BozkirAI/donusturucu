import { parseDataset, serializeDataset, type DataFormat } from "./dataEngine";
import { convertImageFile, generateFaviconPwaPack, type ImageTargetFormat } from "./imageEngine";
import { slugifyFilename, slugifyTurkish } from "./slugify";
import { createZip, type ZipInputEntry } from "./zipEngine";
import { yieldToFrame } from "../lib/format";

export type PipelineDomain = "image" | "data";

export interface PipelineStepDef {
  id: string;
  label: string;
  detail: string;
  kind:
    | "resize"
    | "strip-exif"
    | "convert-image"
    | "fill-bg"
    | "pwa-icons"
    | "slugify"
    | "detect-delim"
    | "clean-rows"
    | "slug-columns"
    | "export-data"
    | "zip-pack";
  enabled: boolean;
  param?: string | number;
}

export interface PipelineRecipe {
  id: string;
  name: string;
  description: string;
  domain: PipelineDomain;
  builtin?: boolean;
  steps: PipelineStepDef[];
}

export const BUILTIN_RECIPES: PipelineRecipe[] = [
  {
    id: "web-webp-pack",
    name: "Tarif 1 · Web Yayın Paketi",
    description:
      "Fotoğrafları maks 1600px genişliğe indirir, EXIF verisini temizler, %82 WebP üretir, dosya adlarını Türkçe slug yapar ve tek ZIP paketler.",
    domain: "image",
    builtin: true,
    steps: [
      { id: "s1", label: "Ölçekle", detail: "Maks 1600px", kind: "resize", enabled: true, param: 1600 },
      { id: "s2", label: "EXIF Temizle", detail: "GPS ve kamera verisi sil", kind: "strip-exif", enabled: true },
      { id: "s3", label: "WebP Dönüştür", detail: "Kalite %82", kind: "convert-image", enabled: true, param: "webp:82" },
      { id: "s4", label: "Slugla", detail: "Türkçe küçük harf tireli", kind: "slugify", enabled: true },
      { id: "s5", label: "ZIP Paketle", detail: "Tek arşiv çıktısı", kind: "zip-pack", enabled: true },
    ],
  },
  {
    id: "social-jpg-pack",
    name: "Tarif 2 · Sunum ve Sosyal Medya",
    description:
      "Görselleri maks 1920px boyutlar, şeffaflığı beyazla doldurur, %88 JPG ve EXIF temizliği sonrası sluglayıp ZIP arşivine koyar.",
    domain: "image",
    builtin: true,
    steps: [
      { id: "s1", label: "Ölçekle", detail: "Maks 1920px", kind: "resize", enabled: true, param: 1920 },
      { id: "s2", label: "Arka Plan Doldur", detail: "#FFFFFF mat dolgu", kind: "fill-bg", enabled: true, param: "#ffffff" },
      { id: "s3", label: "JPG Dönüştür", detail: "Kalite %88 + EXIF sil", kind: "convert-image", enabled: true, param: "jpg:88" },
      { id: "s4", label: "Slugla", detail: "Temiz dosya adları", kind: "slugify", enabled: true },
      { id: "s5", label: "ZIP Paketle", detail: "Tek ZIP indir", kind: "zip-pack", enabled: true },
    ],
  },
  {
    id: "pwa-favicon-factory",
    name: "Tarif 3 · PWA & Favicon Hattı",
    description:
      "Tek logodan 16/32/48 binary favicon.ico, 180/192/512 PNG ikonları, manifest.webmanifest ve HTML etiket paketini tek seferde üretir.",
    domain: "image",
    builtin: true,
    steps: [
      { id: "s1", label: "Kare Merkezle", detail: "1:1 kırpma", kind: "resize", enabled: true, param: 512 },
      { id: "s2", label: "ICO + PNG Üret", detail: "16, 32, 48, 180, 192, 512", kind: "pwa-icons", enabled: true },
      { id: "s3", label: "Manifest Ekle", detail: "PWA JSON + HTML", kind: "slugify", enabled: true },
      { id: "s4", label: "ZIP Paketle", detail: "Yayına hazır arşiv", kind: "zip-pack", enabled: true },
    ],
  },
  {
    id: "data-sql-migration",
    name: "Tarif 4 · Veri Temizleme & SQL Göçü",
    description:
      "CSV/JSON/YAML dosyasının ayırıcısını algılar, boş satırları atar, sütun adlarını slug yapar ve hem SQL INSERT hem temiz JSON üretir.",
    domain: "data",
    builtin: true,
    steps: [
      { id: "d1", label: "Ayırıcı Algıla", detail: "Virgül / Noktalı virgül", kind: "detect-delim", enabled: true },
      { id: "d2", label: "Boş Satır Sil", detail: "Kayıt hijyeni", kind: "clean-rows", enabled: true },
      { id: "d3", label: "Sütun Slugla", detail: "ASCII anahtarlar", kind: "slug-columns", enabled: true },
      { id: "d4", label: "SQL + JSON Üret", detail: "Çift format çıktı", kind: "export-data", enabled: true, param: "sql+json" },
      { id: "d5", label: "ZIP Paketle", detail: "Göç paketi arşivi", kind: "zip-pack", enabled: true },
    ],
  },
  {
    id: "data-report-pack",
    name: "Tarif 5 · E-Tablo Rapor Paketi",
    description:
      "Ham tablo verisini okur, düzenler, Markdown tablosu ve temiz HTML raporunu tek ZIP dosyasında paketler.",
    domain: "data",
    builtin: true,
    steps: [
      { id: "d1", label: "Tablo Oku", detail: "JSON / CSV / YAML", kind: "detect-delim", enabled: true },
      { id: "d2", label: "Boş Satır Sil", detail: "Temiz veri seti", kind: "clean-rows", enabled: true },
      { id: "d3", label: "MD + HTML Üret", detail: "Doküman çıktıları", kind: "export-data", enabled: true, param: "markdown+html" },
      { id: "d4", label: "Slugla", detail: "Temiz dosya adları", kind: "slugify", enabled: true },
      { id: "d5", label: "ZIP Paketle", detail: "Rapor arşivi", kind: "zip-pack", enabled: true },
    ],
  },
];

const STORAGE_KEY = "bozkiredu-donustur-recipes-v1";

export function loadSavedRecipes(): PipelineRecipe[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return BUILTIN_RECIPES;
    const custom = JSON.parse(raw) as PipelineRecipe[];
    if (!Array.isArray(custom)) return BUILTIN_RECIPES;
    return [...BUILTIN_RECIPES, ...custom.filter((r) => !r.builtin)];
  } catch {
    return BUILTIN_RECIPES;
  }
}

export function saveCustomRecipe(recipe: PipelineRecipe): PipelineRecipe[] {
  const existing = loadSavedRecipes().filter((r) => !r.builtin && r.id !== recipe.id);
  const nextCustom = [...existing, { ...recipe, builtin: false }];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextCustom));
  } catch {
    // ignore storage quota errors
  }
  return [...BUILTIN_RECIPES, ...nextCustom];
}

export function deleteCustomRecipe(id: string): PipelineRecipe[] {
  const remaining = loadSavedRecipes().filter((r) => !r.builtin && r.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining));
  } catch {
    // ignore
  }
  return [...BUILTIN_RECIPES, ...remaining];
}

export interface PipelineRunResult {
  zipBytes: Uint8Array;
  zipName: string;
  originalBytes: number;
  outputBytes: number;
  fileCount: number;
  entries: Array<{ name: string; originalBytes: number; outputBytes: number }>;
}

export async function runPipelineRecipe(
  recipe: PipelineRecipe,
  files: File[],
  onStepProgress?: (stepIndex: number, status: "running" | "done") => void
): Promise<PipelineRunResult> {
  if (files.length === 0) {
    throw new Error("Boru hattını çalıştırmak için en az bir dosya ekleyin.");
  }

  const activeSteps = recipe.steps.filter((s) => s.enabled);
  const enc = new TextEncoder();
  const zipEntries: ZipInputEntry[] = [];
  const summaryEntries: Array<{
    name: string;
    originalBytes: number;
    outputBytes: number;
  }> = [];
  const totalInputBytes = files.reduce((s, f) => s + f.size, 0);

  const pulseStep = async (idx: number) => {
    if (idx < activeSteps.length) {
      onStepProgress?.(idx, "running");
      await yieldToFrame();
    }
  };

  const finishStep = async (idx: number) => {
    if (idx < activeSteps.length) {
      onStepProgress?.(idx, "done");
      await yieldToFrame();
    }
  };

  if (recipe.domain === "image") {
    const pwaStep = activeSteps.find((s) => s.kind === "pwa-icons");
    if (pwaStep) {
      for (let sIdx = 0; sIdx < activeSteps.length; sIdx++) {
        await pulseStep(sIdx);
        if (sIdx === 1) {
          const pack = await generateFaviconPwaPack(files[0]);
          return {
            zipBytes: pack.zipBytes,
            zipName: `${slugifyTurkish(files[0].name.replace(/\.[^.]+$/, ""))}-pwa-ikon-paketi.zip`,
            originalBytes: totalInputBytes,
            outputBytes: pack.zipBytes.length,
            fileCount: pack.files.length,
            entries: pack.files.map((f) => ({
              name: f.name,
              originalBytes: files[0].size,
              outputBytes: f.size,
            })),
          };
        }
        await finishStep(sIdx);
      }
    }

    const resizeStep = activeSteps.find((s) => s.kind === "resize");
    const convertStep = activeSteps.find((s) => s.kind === "convert-image");
    const bgStep = activeSteps.find((s) => s.kind === "fill-bg");
    const slugStep = activeSteps.find((s) => s.kind === "slugify");

    const maxWidth =
      typeof resizeStep?.param === "number" ? resizeStep.param : undefined;
    const [fmtRaw, qRaw] = String(convertStep?.param ?? "webp:82").split(":");
    const targetFormat = (fmtRaw as ImageTargetFormat) || "webp";
    const quality = Number(qRaw) || 82;

    for (let sIdx = 0; sIdx < activeSteps.length - 1; sIdx++) {
      await pulseStep(sIdx);
      if (sIdx === 0) {
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const res = await convertImageFile(file, {
            targetFormat,
            quality,
            maxWidth,
            preserveTransparency: !bgStep,
            backgroundColor: String(bgStep?.param ?? "#ffffff"),
            stripExif: true,
            slugifyName: Boolean(slugStep),
          });
          zipEntries.push({ name: res.outputName, data: res.bytes });
          summaryEntries.push({
            name: res.outputName,
            originalBytes: file.size,
            outputBytes: res.bytes.length,
          });
          if (i % 3 === 2) await yieldToFrame();
        }
      }
      await finishStep(sIdx);
    }

    const lastIdx = activeSteps.length - 1;
    await pulseStep(lastIdx);
    const zipBytes = await createZip(zipEntries, { compress: true });
    await finishStep(lastIdx);

    return {
      zipBytes,
      zipName: `${slugifyTurkish(recipe.id)}-cikti.zip`,
      originalBytes: totalInputBytes,
      outputBytes: zipBytes.length,
      fileCount: zipEntries.length,
      entries: summaryEntries,
    };
  }

  // Data pipeline
  const slugCols = Boolean(activeSteps.find((s) => s.kind === "slug-columns"));
  const cleanRows = Boolean(activeSteps.find((s) => s.kind === "clean-rows"));
  const exportStep = activeSteps.find((s) => s.kind === "export-data");
  const formats = String(exportStep?.param ?? "json")
    .split("+")
    .filter(Boolean) as DataFormat[];

  for (let sIdx = 0; sIdx < activeSteps.length - 1; sIdx++) {
    await pulseStep(sIdx);
    if (sIdx === 0) {
      for (const file of files) {
        const text = await file.text();
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "csv";
        const srcFmt: DataFormat =
          ext === "json"
            ? "json"
            : ext === "yaml" || ext === "yml"
              ? "yaml"
              : ext === "tsv"
                ? "tsv"
                : ext === "xml"
                  ? "xml"
                  : ext === "sql"
                    ? "sql"
                    : "csv";

        const parsed = parseDataset(text, srcFmt, "auto");
        let cols = parsed.columns;
        let rows = parsed.rows;

        if (cleanRows) {
          rows = rows.filter((r) =>
            Object.values(r).some((v) => v !== null && String(v).trim() !== "")
          );
        }

        if (slugCols) {
          const map = new Map<string, string>();
          cols = cols.map((c) => {
            const s = slugifyTurkish(c).replace(/-/g, "_");
            map.set(c, s);
            return s;
          });
          rows = rows.map((r) => {
            const next: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(r)) {
              next[map.get(k) ?? k] = v;
            }
            return next;
          });
        }

        const tableName = slugifyTurkish(file.name.replace(/\.[^.]+$/, "")).replace(/-/g, "_");
        for (const outFmt of formats) {
          const outExt = outFmt === "markdown" ? "md" : outFmt;
          const outText = serializeDataset(
            { columns: cols, rows },
            outFmt,
            { pretty: true, tableName }
          );
          const data = enc.encode(outText);
          const outName = slugifyFilename(file.name, outExt);
          zipEntries.push({ name: outName, data });
          summaryEntries.push({
            name: outName,
            originalBytes: file.size,
            outputBytes: data.length,
          });
        }
      }
    }
    await finishStep(sIdx);
  }

  const lastIdx = activeSteps.length - 1;
  await pulseStep(lastIdx);
  const zipBytes = await createZip(zipEntries, { compress: true });
  await finishStep(lastIdx);

  return {
    zipBytes,
    zipName: `${slugifyTurkish(recipe.id)}-paket.zip`,
    originalBytes: totalInputBytes,
    outputBytes: zipBytes.length,
    fileCount: zipEntries.length,
    entries: summaryEntries,
  };
}
