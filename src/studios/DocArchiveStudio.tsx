import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  htmlToMarkdown,
  markdownOrHtmlToPlainText,
  markdownToStyledHtml,
} from "../engines/docEngine";
import { convertImageFile } from "../engines/imageEngine";
import {
  buildA4Pdf,
  renderTurkishTextPageToJpeg,
  type PdfPageInput,
} from "../engines/pdfGenerator";
import {
  createSamplePngFiles,
  createSampleZipFile,
  SAMPLE_MARKDOWN_DOC,
} from "../engines/samples";
import {
  createZip,
  extractZipEntry,
  inspectZip,
  type ZipEntryInfo,
} from "../engines/zipEngine";
import {
  downloadBytes,
  formatBytes,
  handleCardSpotlight,
} from "../lib/format";
import { CopyButton, DownloadActionButton } from "../components/ActionButtons";
import { IconSpark, IconTrash, IconUpload } from "../components/Icons";
import { SavingsBar } from "../components/SavingsBar";

interface DocArchiveStudioProps {
  incomingFiles?: File[];
}

type DocSubTab = "markdown" | "pdf" | "zip";

export default function DocArchiveStudio({
  incomingFiles,
}: DocArchiveStudioProps) {
  const [subTab, setSubTab] = useState<DocSubTab>("markdown");

  // Markdown <-> HTML <-> Text state
  const [docMode, setDocMode] = useState<"md2html" | "html2md" | "toText">("md2html");
  const [docTitle, setDocTitle] = useState("BozkırEdu Atölye Belgesi");
  const [docSource, setDocSource] = useState(SAMPLE_MARKDOWN_DOC);

  // A4 PDF packer state
  const [pdfFiles, setPdfFiles] = useState<File[]>([]);
  const [pdfText, setPdfText] = useState(SAMPLE_MARKDOWN_DOC);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);

  // ZIP manager state
  const [zipBuildFiles, setZipBuildFiles] = useState<File[]>([]);
  const [createdZip, setCreatedZip] = useState<{
    bytes: Uint8Array;
    rawSize: number;
  } | null>(null);
  const [openedZipBytes, setOpenedZipBytes] = useState<Uint8Array | null>(null);
  const [openedZipName, setOpenedZipName] = useState("");
  const [zipEntries, setZipEntries] = useState<ZipEntryInfo[]>([]);
  const [selectedEntries, setSelectedEntries] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const zipBuildInputRef = useRef<HTMLInputElement>(null);
  const zipOpenInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!incomingFiles || incomingFiles.length === 0) return;
    const first = incomingFiles[0];
    const ext = first.name.split(".").pop()?.toLowerCase() ?? "";
    if (ext === "zip") {
      setSubTab("zip");
      void openZipFile(first);
    } else if (ext === "md" || ext === "html" || ext === "txt") {
      setSubTab("markdown");
      void first.text().then((t) => {
        setDocSource(t);
        setDocMode(ext === "html" ? "html2md" : "md2html");
      });
    } else if (first.type.startsWith("image/")) {
      setSubTab("pdf");
      setPdfFiles(incomingFiles);
    }
  }, [incomingFiles]);

  const docOutput = useMemo(() => {
    if (docMode === "md2html") return markdownToStyledHtml(docSource, docTitle);
    if (docMode === "html2md") return htmlToMarkdown(docSource);
    return markdownOrHtmlToPlainText(docSource);
  }, [docMode, docSource, docTitle]);

  const generatePdf = async () => {
    setPdfBusy(true);
    setError(null);
    try {
      const pages: PdfPageInput[] = [];
      if (pdfText.trim()) {
        const textPage = await renderTurkishTextPageToJpeg(
          docTitle,
          markdownOrHtmlToPlainText(pdfText)
        );
        pages.push(textPage);
      }
      for (const file of pdfFiles) {
        if (file.type.startsWith("image/")) {
          const jpg = await convertImageFile(file, {
            targetFormat: "jpg",
            quality: 88,
            maxWidth: 1654,
            preserveTransparency: false,
            backgroundColor: "#ffffff",
            stripExif: true,
            slugifyName: false,
          });
          pages.push({
            kind: "jpeg",
            jpegBytes: jpg.bytes,
            width: jpg.width,
            height: jpg.height,
            caption: file.name,
          });
          URL.revokeObjectURL(jpg.previewUrl);
        } else {
          const txt = await file.text();
          pages.push(await renderTurkishTextPageToJpeg(file.name, txt));
        }
      }
      if (pages.length === 0) {
        throw new Error("A4 PDF oluşturmak için metin yazın veya dosya ekleyin.");
      }
      setPdfBytes(buildA4Pdf(pages));
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF üretilemedi.");
    } finally {
      setPdfBusy(false);
    }
  };

  const buildLocalZip = async () => {
    if (zipBuildFiles.length === 0) return;
    setError(null);
    try {
      const entries = await Promise.all(
        zipBuildFiles.map(async (f) => ({
          name: f.name,
          data: new Uint8Array(await f.arrayBuffer()),
          lastModified: new Date(f.lastModified),
        }))
      );
      const rawSize = entries.reduce((s, e) => s + e.data.length, 0);
      const bytes = await createZip(entries, { compress: true });
      setCreatedZip({ bytes, rawSize });
    } catch (e) {
      setError(e instanceof Error ? e.message : "ZIP arşivi oluşturulamadı.");
    }
  };

  const openZipFile = async (file: File) => {
    setError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const list = inspectZip(bytes);
      setOpenedZipBytes(bytes);
      setOpenedZipName(file.name);
      setZipEntries(list);
      setSelectedEntries(list.filter((e) => !e.isDirectory).map((e) => e.name));
    } catch (e) {
      setError(e instanceof Error ? e.message : "ZIP arşivi okunamadı.");
    }
  };

  const extractSingle = async (entry: ZipEntryInfo) => {
    if (!openedZipBytes) return;
    try {
      const data = await extractZipEntry(openedZipBytes, entry);
      const fname = entry.name.split("/").pop() || entry.name;
      downloadBytes(data, fname);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dosya arşivden çıkarılamadı.");
    }
  };

  const extractSelected = async () => {
    if (!openedZipBytes || selectedEntries.length === 0) return;
    const targets = zipEntries.filter(
      (e) => !e.isDirectory && selectedEntries.includes(e.name)
    );
    for (const t of targets) {
      await extractSingle(t);
    }
  };

  return (
    <div className="panel-enter space-y-5">
      <div className="surface-card spotlight-card p-5" onMouseMove={handleCardSpotlight}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold" style={{ color: "var(--ink-primary)" }}>
              Doküman ve Arşiv Motoru
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
              Markdown ↔ Stilize HTML ↔ Düz Metin · Çoklu Görsel/Metin → A4 PDF · Saf Yerel ZIP Oluştur / Seçerek Aç
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Doküman alt araçları">
            {(
              [
                ["markdown", "Markdown / HTML / Metin"],
                ["pdf", "A4 PDF Paketle"],
                ["zip", "ZIP Oluştur & Aç"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={subTab === id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`pressable px-3 py-1.5 text-xs ${
                  subTab === id ? "btn-ink" : "btn-subtle"
                }`}
              >
                {label}
              </button>
            ))}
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

      {/* Sub-tab 1: Markdown / HTML / Text */}
      {subTab === "markdown" && (
        <div className="space-y-4">
          <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["md2html", "Markdown → Stilize HTML"],
                  ["html2md", "HTML → Markdown"],
                  ["toText", "Markdown/HTML → Düz Metin"],
                ] as const
              ).map(([m, lbl]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={docMode === m}
                  onClick={() => setDocMode(m)}
                  className={`pressable px-3 py-1.5 text-xs ${
                    docMode === m ? "btn-ink" : "btn-subtle"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDocMode("md2html");
                  setDocSource(SAMPLE_MARKDOWN_DOC);
                }}
                className="pressable btn-subtle inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <IconSpark size={14} />
                <span>Örnek Markdown</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="surface-card p-4 flex flex-col gap-2">
              <label htmlFor="doc-src" className="text-xs font-bold font-mono-code uppercase" style={{ color: "var(--ink-secondary)" }}>
                Kaynak Belge
              </label>
              <textarea
                id="doc-src"
                rows={14}
                value={docSource}
                onInput={(e) => setDocSource(e.currentTarget.value)}
                className="field-input font-mono-code text-xs leading-relaxed thin-scroll"
              />
            </div>

            <div className="surface-card p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="doc-out" className="text-xs font-bold font-mono-code uppercase" style={{ color: "var(--ink-secondary)" }}>
                  Çıktı ({docMode === "md2html" ? "HTML" : docMode === "html2md" ? "Markdown" : "Düz Metin"})
                </label>
                <div className="flex items-center gap-1.5">
                  <CopyButton text={docOutput} />
                  <DownloadActionButton
                    onClick={() => {
                      const ext =
                        docMode === "md2html"
                          ? "html"
                          : docMode === "html2md"
                            ? "md"
                            : "txt";
                      downloadBytes(
                        new TextEncoder().encode(docOutput),
                        `bozkiredu-belge.${ext}`,
                        "text/plain;charset=utf-8"
                      );
                    }}
                    label="İndir"
                    className="btn-ink px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
              <textarea
                id="doc-out"
                rows={14}
                readOnly
                value={docOutput}
                className="field-input font-mono-code text-xs leading-relaxed thin-scroll"
              />
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 2: A4 PDF Packer */}
      {subTab === "pdf" && (
        <div className="surface-card p-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="pdf-title" className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
                Belge Başlığı
              </label>
              <input
                id="pdf-title"
                type="text"
                value={docTitle}
                onInput={(e) => setDocTitle(e.currentTarget.value)}
                className="field-input text-xs"
              />
              <label htmlFor="pdf-text" className="block text-xs font-semibold mt-3 mb-1.5" style={{ color: "var(--ink-secondary)" }}>
                İlk Sayfa Metni (İsteğe bağlı, Türkçe karakter destekli)
              </label>
              <textarea
                id="pdf-text"
                rows={8}
                value={pdfText}
                onInput={(e) => setPdfText(e.currentTarget.value)}
                className="field-input text-xs leading-relaxed"
              />
            </div>

            <div className="flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold" style={{ color: "var(--ink-secondary)" }}>
                    Eklenecek Görsel / Metin Dosyaları ({pdfFiles.length})
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => setPdfFiles(await createSamplePngFiles())}
                      className="pressable btn-subtle inline-flex items-center gap-1 px-2.5 py-1 text-xs"
                    >
                      <IconSpark size={13} />
                      <span>Örnek 3 Sayfa</span>
                    </button>
                    <input
                      ref={pdfInputRef}
                      type="file"
                      multiple
                      accept="image/*,.txt,.md"
                      className="sr-only"
                      aria-label="PDF sayfaları için dosya seç"
                      onChange={(e) => {
                        if (e.currentTarget.files) {
                          setPdfFiles((prev) => [
                            ...prev,
                            ...Array.from(e.currentTarget.files!),
                          ]);
                        }
                        e.currentTarget.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => pdfInputRef.current?.click()}
                      className="pressable btn-outline inline-flex items-center gap-1 px-2.5 py-1 text-xs"
                    >
                      <IconUpload size={13} />
                      <span>Ekle</span>
                    </button>
                  </div>
                </div>

                {pdfFiles.length === 0 ? (
                  <div
                    className="hatch-surface rounded-lg border p-6 text-center text-xs"
                    style={{ borderColor: "var(--border-hairline)", color: "var(--ink-muted)" }}
                  >
                    Birden fazla PNG/JPG görseli veya metin dosyasını A4 PDF sayfaları olarak birleştirin.
                  </div>
                ) : (
                  <ul className="space-y-1.5 max-h-48 overflow-y-auto thin-scroll">
                    {pdfFiles.map((f, idx) => (
                      <li
                        key={`${f.name}-${idx}`}
                        className="flex items-center justify-between rounded-lg border px-3 py-1.5 text-xs"
                        style={{
                          borderColor: "var(--border-hairline)",
                          backgroundColor: "var(--surface-subtle)",
                        }}
                      >
                        <span className="truncate font-mono-code">{idx + 1}. {f.name}</span>
                        <button
                          type="button"
                          aria-label={`${f.name} dosyasını kaldır`}
                          onClick={() =>
                            setPdfFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="pressable btn-subtle p-1"
                        >
                          <IconTrash size={12} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={generatePdf}
                  disabled={pdfBusy}
                  className="pressable btn-ink px-4 py-2 text-xs"
                >
                  {pdfBusy ? "A4 PDF Hazırlanıyor..." : "A4 PDF Oluştur"}
                </button>
                {pdfBytes && (
                  <DownloadActionButton
                    onClick={() =>
                      downloadBytes(pdfBytes, "bozkiredu-a4-belge.pdf", "application/pdf")
                    }
                    label={`PDF İndir (${formatBytes(pdfBytes.length)})`}
                    className="btn-outline px-3.5 py-2 text-xs"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Local ZIP Create & Inspect/Extract */}
      {subTab === "zip" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Create ZIP */}
          <div className="surface-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
                Yerel ZIP Arşivi Oluştur
              </h3>
              <div className="flex items-center gap-1.5">
                <input
                  ref={zipBuildInputRef}
                  type="file"
                  multiple
                  className="sr-only"
                  aria-label="ZIP için dosya seç"
                  onChange={(e) => {
                    if (e.currentTarget.files) {
                      setZipBuildFiles((prev) => [
                        ...prev,
                        ...Array.from(e.currentTarget.files!),
                      ]);
                      setCreatedZip(null);
                    }
                    e.currentTarget.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => zipBuildInputRef.current?.click()}
                  className="pressable btn-outline inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                >
                  <IconUpload size={13} />
                  <span>Dosya Ekle</span>
                </button>
              </div>
            </div>

            {zipBuildFiles.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                DEFLATE sıkıştırma ve UTF-8 Türkçe dosya adı desteğiyle saf tarayıcı içi ZIP arşivi üretin.
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-52 overflow-y-auto thin-scroll">
                {zipBuildFiles.map((f, i) => (
                  <li
                    key={`${f.name}-${i}`}
                    className="flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-mono-code"
                    style={{
                      borderColor: "var(--border-hairline)",
                      backgroundColor: "var(--surface-subtle)",
                    }}
                  >
                    <span className="truncate">{f.name}</span>
                    <span className="tabular-nums ml-2 shrink-0" style={{ color: "var(--ink-muted)" }}>
                      {formatBytes(f.size)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              {zipBuildFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setZipBuildFiles([]);
                    setCreatedZip(null);
                  }}
                  className="pressable btn-subtle px-3 py-1.5 text-xs"
                >
                  Temizle
                </button>
              )}
              <button
                type="button"
                onClick={buildLocalZip}
                disabled={zipBuildFiles.length === 0}
                className="pressable btn-ink px-4 py-2 text-xs"
              >
                ZIP Paketle ({zipBuildFiles.length})
              </button>
            </div>

            {createdZip && (
              <div className="space-y-3">
                <SavingsBar
                  oldBytes={createdZip.rawSize}
                  newBytes={createdZip.bytes.length}
                  label="ZIP Sıkıştırma Kazancı"
                />
                <div className="flex justify-end">
                  <DownloadActionButton
                    onClick={() =>
                      downloadBytes(createdZip.bytes, "bozkiredu-arsiv.zip", "application/zip")
                    }
                    label="ZIP Arşivini İndir"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Inspect & Extract ZIP */}
          <div className="surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
                Mevcut ZIP İçeriğini İncele & Aç
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => openZipFile(await createSampleZipFile())}
                  className="pressable btn-subtle inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                >
                  <IconSpark size={13} />
                  <span>Örnek ZIP Aç</span>
                </button>
                <input
                  ref={zipOpenInputRef}
                  type="file"
                  accept=".zip,application/zip"
                  className="sr-only"
                  aria-label="Açılacak ZIP dosyasını seç"
                  onChange={(e) => {
                    const f = e.currentTarget.files?.[0];
                    if (f) void openZipFile(f);
                    e.currentTarget.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => zipOpenInputRef.current?.click()}
                  className="pressable btn-outline inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                >
                  <IconUpload size={13} />
                  <span>ZIP Seç</span>
                </button>
              </div>
            </div>

            {zipEntries.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                Bir <code>.zip</code> dosyası yükleyin veya "Örnek ZIP Aç" ile içindekileri CRC-32 doğrulamasıyla tek tek ya da topluca çıkarın.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono-code">
                  <span className="font-semibold">{openedZipName}</span>
                  <span style={{ color: "var(--ink-muted)" }}>{zipEntries.length} kayıt</span>
                </div>
                <ul className="space-y-1.5 max-h-56 overflow-y-auto thin-scroll">
                  {zipEntries
                    .filter((e) => !e.isDirectory)
                    .map((entry) => {
                      const checked = selectedEntries.includes(entry.name);
                      return (
                        <li
                          key={entry.name}
                          className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs"
                          style={{
                            borderColor: "var(--border-hairline)",
                            backgroundColor: "var(--surface-subtle)",
                          }}
                        >
                          <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedEntries((prev) =>
                                  checked
                                    ? prev.filter((n) => n !== entry.name)
                                    : [...prev, entry.name]
                                )
                              }
                            />
                            <span className="truncate font-mono-code" title={entry.name}>
                              {entry.name}
                            </span>
                          </label>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono-code text-[11px] tabular-nums" style={{ color: "var(--ink-muted)" }}>
                              {formatBytes(entry.uncompressedSize)}
                            </span>
                            <button
                              type="button"
                              onClick={() => void extractSingle(entry)}
                              className="pressable btn-outline px-2 py-0.5 text-[11px]"
                            >
                              Aç
                            </button>
                          </div>
                        </li>
                      );
                    })}
                </ul>
                <div className="flex justify-end">
                  <DownloadActionButton
                    onClick={extractSelected}
                    label={`Seçilileri Çıkar (${selectedEntries.length})`}
                    disabled={selectedEntries.length === 0}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
