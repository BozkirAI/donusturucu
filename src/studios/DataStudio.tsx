import { useEffect, useMemo, useState } from "preact/hooks";
import {
  convertData,
  parseDataset,
  type DataFormat,
} from "../engines/dataEngine";
import { SAMPLE_CSV_SEMICOLON, SAMPLE_JSON_DATA } from "../engines/samples";
import { downloadBytes, formatBytes, handleCardSpotlight } from "../lib/format";
import { CopyButton, DownloadActionButton } from "../components/ActionButtons";
import { IconSpark } from "../components/Icons";

interface DataStudioProps {
  incomingFiles?: File[];
  quickTarget?: string | null;
}

const DATA_FORMATS: Array<{ id: DataFormat; label: string; ext: string }> = [
  { id: "json", label: "JSON", ext: "json" },
  { id: "csv", label: "CSV", ext: "csv" },
  { id: "tsv", label: "TSV", ext: "tsv" },
  { id: "yaml", label: "YAML", ext: "yaml" },
  { id: "xml", label: "XML", ext: "xml" },
  { id: "sql", label: "SQL INSERT", ext: "sql" },
  { id: "markdown", label: "Markdown", ext: "md" },
  { id: "html", label: "HTML Tablo", ext: "html" },
];

export default function DataStudio({
  incomingFiles,
  quickTarget,
}: DataStudioProps) {
  const [sourceFormat, setSourceFormat] = useState<DataFormat>("csv");
  const [targetFormat, setTargetFormat] = useState<DataFormat>("json");
  const [sourceText, setSourceText] = useState(SAMPLE_CSV_SEMICOLON);
  const [delimiter, setDelimiter] = useState<"," | ";" | "\t" | "auto">("auto");
  const [pretty, setPretty] = useState(true);
  const [tableName, setTableName] = useState("ogrenciler");
  const [filterQuery, setFilterQuery] = useState("");
  const [hiddenCols, setHiddenCols] = useState<string[]>([]);
  const [pulseKey, setPulseKey] = useState(0);

  useEffect(() => {
    if (!incomingFiles || incomingFiles.length === 0) return;
    const f = incomingFiles[0];
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    const map: Record<string, DataFormat> = {
      json: "json",
      csv: "csv",
      tsv: "tsv",
      yaml: "yaml",
      yml: "yaml",
      xml: "xml",
      sql: "sql",
      md: "markdown",
      html: "html",
    };
    if (map[ext]) setSourceFormat(map[ext]);
    void f.text().then((txt) => {
      setSourceText(txt);
      setHiddenCols([]);
    });
  }, [incomingFiles]);

  useEffect(() => {
    if (!quickTarget) return;
    const t = quickTarget.toLowerCase();
    const hit = DATA_FORMATS.find((d) => d.id === t || d.label.toLowerCase().startsWith(t));
    if (hit) setTargetFormat(hit.id);
  }, [quickTarget]);

  const parsedBase = useMemo(() => {
    try {
      return {
        dataset: parseDataset(sourceText, sourceFormat, delimiter),
        error: null as string | null,
      };
    } catch (e) {
      return {
        dataset: { columns: [], rows: [], detectedDelimiter: undefined },
        error: e instanceof Error ? e.message : "Kaynak veri ayrıştırılamadı.",
      };
    }
  }, [sourceText, sourceFormat, delimiter]);

  const selectedColumns = useMemo(
    () => parsedBase.dataset.columns.filter((c) => !hiddenCols.includes(c)),
    [parsedBase.dataset.columns, hiddenCols]
  );

  const converted = useMemo(() => {
    if (parsedBase.error) return { output: "", error: parsedBase.error };
    try {
      const res = convertData(sourceText, sourceFormat, targetFormat, {
        pretty,
        delimiter,
        tableName,
        selectedColumns,
        filterQuery,
      });
      return { output: res.output, error: null as string | null };
    } catch (e) {
      return {
        output: "",
        error: e instanceof Error ? e.message : "Dönüştürme hatası.",
      };
    }
  }, [
    sourceText,
    sourceFormat,
    targetFormat,
    pretty,
    delimiter,
    tableName,
    selectedColumns,
    filterQuery,
    parsedBase.error,
  ]);

  // Trigger subtle highlight shimmer on target panel whenever live output updates
  useEffect(() => {
    setPulseKey((k) => k + 1);
  }, [converted.output]);

  const toggleColumn = (col: string) => {
    setHiddenCols((prev) =>
      prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col]
    );
  };

  const targetMeta = DATA_FORMATS.find((d) => d.id === targetFormat)!;
  const outputBytes = useMemo(
    () => new TextEncoder().encode(converted.output).length,
    [converted.output]
  );

  return (
    <div className="panel-enter space-y-5">
      <div className="surface-card spotlight-card p-5" onMouseMove={handleCardSpotlight}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold" style={{ color: "var(--ink-primary)" }}>
              Veri ve Tablo Motoru
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
              JSON, CSV, TSV, YAML, XML, SQL INSERT, Markdown ve HTML tablosu arasında anlık çift yönlü dönüşüm
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSourceFormat("csv");
                setTargetFormat("yaml");
                setSourceText(SAMPLE_CSV_SEMICOLON);
                setHiddenCols([]);
              }}
              className="pressable btn-subtle inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <IconSpark size={14} />
              <span>Örnek CSV (;)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceFormat("json");
                setTargetFormat("sql");
                setSourceText(SAMPLE_JSON_DATA);
                setHiddenCols([]);
              }}
              className="pressable btn-subtle inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <IconSpark size={14} />
              <span>Örnek JSON</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const prevTarget = targetFormat;
                setSourceFormat(prevTarget);
                setTargetFormat(sourceFormat);
                if (converted.output) setSourceText(converted.output);
                setHiddenCols([]);
              }}
              className="pressable btn-outline px-3 py-1.5 text-xs"
            >
              Yönü Çevir (↔)
            </button>
          </div>
        </div>

        {/* Controls row */}
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
          <div>
            <label htmlFor="data-src-fmt" className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
              Kaynak Format
            </label>
            <select
              id="data-src-fmt"
              value={sourceFormat}
              onChange={(e) => {
                setSourceFormat(e.currentTarget.value as DataFormat);
                setHiddenCols([]);
              }}
              className="field-input text-xs font-semibold"
            >
              {DATA_FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="data-dst-fmt" className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
              Hedef Format
            </label>
            <select
              id="data-dst-fmt"
              value={targetFormat}
              onChange={(e) => setTargetFormat(e.currentTarget.value as DataFormat)}
              className="field-input text-xs font-semibold"
            >
              {DATA_FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="data-delim" className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
              Ayırıcı {parsedBase.dataset.detectedDelimiter && `(Algılanan: ${parsedBase.dataset.detectedDelimiter === "\t" ? "TAB" : parsedBase.dataset.detectedDelimiter})`}
            </label>
            <select
              id="data-delim"
              value={delimiter}
              onChange={(e) =>
                setDelimiter(e.currentTarget.value as "," | ";" | "\t" | "auto")
              }
              className="field-input text-xs"
            >
              <option value="auto">Otomatik Algıla (, / ; / TAB)</option>
              <option value=",">Virgül (,)</option>
              <option value=";">Noktalı Virgül (;)</option>
              <option value="\t">Sekme (TAB)</option>
            </select>
          </div>

          <div>
            <label htmlFor="data-filter" className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
              Satır Filtrele / SQL Tablo Adı
            </label>
            <div className="flex gap-1.5">
              <input
                id="data-filter"
                type="search"
                placeholder="Satır ara..."
                value={filterQuery}
                onInput={(e) => setFilterQuery(e.currentTarget.value)}
                className="field-input text-xs"
              />
              {targetFormat === "sql" && (
                <input
                  aria-label="SQL tablo adı"
                  type="text"
                  value={tableName}
                  onInput={(e) => setTableName(e.currentTarget.value)}
                  className="field-input w-28 font-mono-code text-xs"
                />
              )}
            </div>
          </div>
        </div>

        {/* Column selector pills & pretty/minify */}
        {parsedBase.dataset.columns.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3" style={{ borderColor: "var(--border-hairline)" }}>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold mr-1" style={{ color: "var(--ink-muted)" }}>
                Sütunlar ({selectedColumns.length}/{parsedBase.dataset.columns.length}):
              </span>
              {parsedBase.dataset.columns.map((col) => {
                const active = !hiddenCols.includes(col);
                return (
                  <button
                    key={col}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleColumn(col)}
                    className={`pressable rounded-md border px-2 py-0.5 text-[11px] font-mono-code ${
                      active ? "btn-ink" : "btn-subtle opacity-60"
                    }`}
                  >
                    {col}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                aria-pressed={pretty}
                onClick={() => setPretty(true)}
                className={`pressable px-2.5 py-1 text-xs ${pretty ? "btn-ink" : "btn-subtle"}`}
              >
                Pretty Print
              </button>
              <button
                type="button"
                aria-pressed={!pretty}
                onClick={() => setPretty(false)}
                className={`pressable px-2.5 py-1 text-xs ${!pretty ? "btn-ink" : "btn-subtle"}`}
              >
                Minify
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Dual live editor */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="surface-card p-4 flex min-w-0 flex-col">
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="data-source-editor" className="text-xs font-bold uppercase tracking-wide font-mono-code" style={{ color: "var(--ink-secondary)" }}>
              Kaynak ({sourceFormat.toUpperCase()}) · {parsedBase.dataset.rows.length} satır
            </label>
            <button
              type="button"
              onClick={() => setSourceText("")}
              className="pressable btn-subtle px-2 py-1 text-[11px]"
            >
              Temizle
            </button>
          </div>
          <textarea
            id="data-source-editor"
            rows={14}
            value={sourceText}
            onInput={(e) => setSourceText(e.currentTarget.value)}
            spellcheck={false}
            className="field-input font-mono-code text-xs leading-relaxed thin-scroll flex-1 resize-y"
            placeholder="JSON, CSV, YAML, XML, SQL veya Markdown tablosu yapıştırın..."
          />
        </div>

        <div className="surface-card relative p-4 flex flex-col">
          <span
            key={pulseKey}
            className="sync-shimmer-ring"
            data-pulse={String(pulseKey > 1)}
            aria-hidden="true"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <label htmlFor="data-target-editor" className="text-xs font-bold uppercase tracking-wide font-mono-code" style={{ color: "var(--ink-secondary)" }}>
              Hedef ({targetMeta.label}) · {formatBytes(outputBytes)}
            </label>
            <div className="flex items-center gap-1.5">
              <CopyButton text={converted.output} />
              <DownloadActionButton
                onClick={() =>
                  downloadBytes(
                    new TextEncoder().encode(converted.output),
                    `bozkiredu-veri.${targetMeta.ext}`,
                    "text/plain;charset=utf-8"
                  )
                }
                label={`.${targetMeta.ext} İndir`}
                className="btn-ink px-3 py-1.5 text-xs"
                disabled={!converted.output}
              />
            </div>
          </div>

          {converted.error ? (
            <div
              role="alert"
              className="rounded-lg p-3 text-xs font-medium"
              style={{
                backgroundColor: "var(--accent-err-bg)",
                color: "var(--accent-err)",
              }}
            >
              {converted.error}
            </div>
          ) : (
            <textarea
              id="data-target-editor"
              rows={14}
              readOnly
              value={converted.output}
              className="field-input font-mono-code text-xs leading-relaxed thin-scroll flex-1 resize-y"
            />
          )}
        </div>
      </div>
    </div>
  );
}
