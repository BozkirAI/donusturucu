export type DataFormat =
  | "json"
  | "csv"
  | "tsv"
  | "yaml"
  | "xml"
  | "sql"
  | "markdown"
  | "html";

export type DataRow = Record<string, unknown>;

export interface ParsedDataset {
  columns: string[];
  rows: DataRow[];
  detectedDelimiter?: "," | ";" | "\t";
}

export interface DataFormatOptions {
  pretty?: boolean;
  delimiter?: "," | ";" | "\t" | "auto";
  tableName?: string;
  xmlRoot?: string;
  xmlItem?: string;
  selectedColumns?: string[];
  filterQuery?: string;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function unescapeXml(str: string): string {
  return str
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

function parseScalar(raw: string): unknown {
  const s = raw.trim();
  if (s === "" || s === "null" || s === "NULL" || s === "~") return null;
  if (s === "true" || s === "TRUE") return true;
  if (s === "false" || s === "FALSE") return false;
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    const inner = s.slice(1, -1);
    return s.startsWith('"')
      ? inner
          .replace(/\\n/g, "\n")
          .replace(/\\t/g, "\t")
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, "\\")
      : inner.replace(/''/g, "'");
  }
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (Number.isSafeInteger(n) || s.includes(".")) return n;
  }
  return s;
}

export function detectCsvDelimiter(input: string): "," | ";" | "\t" {
  const firstLines = input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 5);
  const sample = firstLines.join("\n");
  const candidates: Array<"," | ";" | "\t"> = ["\t", ";", ","];
  let best: "," | ";" | "\t" = ",";
  let bestScore = -1;

  for (const delim of candidates) {
    let inQuotes = false;
    let count = 0;
    for (let i = 0; i < sample.length; i++) {
      const ch = sample[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === delim) count++;
    }
    if (count > bestScore) {
      bestScore = count;
      best = delim;
    }
  }
  return bestScore > 0 ? best : ",";
}

export function parseDelimited(
  input: string,
  delimiter: "," | ";" | "\t"
): ParsedDataset {
  const rowsRaw: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell);
      rowsRaw.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell);
      rowsRaw.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rowsRaw.push(row);
  }

  const nonEmpty = rowsRaw.filter((r) => r.some((c) => c.trim().length > 0));
  if (nonEmpty.length === 0) {
    return { columns: [], rows: [], detectedDelimiter: delimiter };
  }

  const headers = nonEmpty[0].map((h, idx) => h.trim() || `sutun_${idx + 1}`);
  const rows: DataRow[] = [];
  for (let r = 1; r < nonEmpty.length; r++) {
    const line = nonEmpty[r];
    const obj: DataRow = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = parseScalar(line[c] ?? "");
    }
    rows.push(obj);
  }

  return { columns: headers, rows, detectedDelimiter: delimiter };
}

function collectColumns(rows: DataRow[]): string[] {
  const set = new Set<string>();
  for (const row of rows) {
    for (const k of Object.keys(row)) set.add(k);
  }
  return Array.from(set);
}

function parseJsonDataset(input: string): ParsedDataset {
  const parsed = JSON.parse(input);
  let rows: DataRow[];
  if (Array.isArray(parsed)) {
    rows = parsed.map((item) =>
      item && typeof item === "object" && !Array.isArray(item)
        ? (item as DataRow)
        : { deger: item }
    );
  } else if (parsed && typeof parsed === "object") {
    const values = Object.values(parsed as Record<string, unknown>);
    if (values.length === 1 && Array.isArray(values[0])) {
      rows = (values[0] as unknown[]).map((item) =>
        item && typeof item === "object" && !Array.isArray(item)
          ? (item as DataRow)
          : { deger: item }
      );
    } else {
      rows = [parsed as DataRow];
    }
  } else {
    rows = [{ deger: parsed }];
  }
  return { columns: collectColumns(rows), rows };
}

function parseYamlDataset(input: string): ParsedDataset {
  const lines = input.split(/\r?\n/);
  const rows: DataRow[] = [];
  let current: DataRow | null = null;
  let rootObj: DataRow | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed === "---") continue;

    if (trimmed.startsWith("- ")) {
      if (current) rows.push(current);
      current = {};
      const rest = trimmed.slice(2).trim();
      const colonIdx = rest.indexOf(":");
      if (colonIdx > 0) {
        const key = rest.slice(0, colonIdx).trim();
        const val = rest.slice(colonIdx + 1).trim();
        current[key] = parseScalar(val);
      } else if (rest.length > 0) {
        current.deger = parseScalar(rest);
      }
      continue;
    }

    const colonIdx = trimmed.indexOf(":");
    if (colonIdx > 0) {
      const key = trimmed.slice(0, colonIdx).trim().replace(/^["']|["']$/g, "");
      const val = trimmed.slice(colonIdx + 1).trim();
      if (current) {
        current[key] = parseScalar(val);
      } else {
        if (!rootObj) rootObj = {};
        if (val !== "") {
          rootObj[key] = parseScalar(val);
        }
      }
    }
  }

  if (current) rows.push(current);
  if (rows.length === 0 && rootObj && Object.keys(rootObj).length > 0) {
    rows.push(rootObj);
  }

  return { columns: collectColumns(rows), rows };
}

function parseXmlDataset(input: string): ParsedDataset {
  const clean = input
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();

  const rootMatch = clean.match(/^<([a-zA-Z_][\w:.-]*)(?:\s[^>]*)?>([\s\S]*)<\/\1>\s*$/);
  const body = rootMatch ? rootMatch[2] : clean;

  const rows: DataRow[] = [];
  const itemRegex = /<([a-zA-Z_][\w:.-]*)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(body)) !== null) {
    const inner = match[2];
    const row: DataRow = {};
    const fieldRegex = /<([a-zA-Z_][\w:.-]*)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g;
    let fMatch: RegExpExecArray | null;
    let foundFields = false;
    while ((fMatch = fieldRegex.exec(inner)) !== null) {
      foundFields = true;
      row[fMatch[1]] = parseScalar(unescapeXml(fMatch[2].trim()));
    }
    if (foundFields) {
      rows.push(row);
    } else if (inner.trim().length > 0) {
      rows.push({ [match[1]]: parseScalar(unescapeXml(inner.trim())) });
    }
  }

  return { columns: collectColumns(rows), rows };
}

function splitSqlValues(listStr: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inSingle = false;
  for (let i = 0; i < listStr.length; i++) {
    const ch = listStr[i];
    const next = listStr[i + 1];
    if (inSingle) {
      if (ch === "'" && next === "'") {
        cur += "''";
        i++;
      } else if (ch === "'") {
        cur += "'";
        inSingle = false;
      } else {
        cur += ch;
      }
    } else if (ch === "'") {
      cur += "'";
      inSingle = true;
    } else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim().length > 0) out.push(cur.trim());
  return out;
}

function parseSqlDataset(input: string): ParsedDataset {
  const rows: DataRow[] = [];
  const stmtRegex =
    /INSERT\s+INTO\s+[`"\[]?[\w.-]+[`"\]]?\s*\(([^)]+)\)\s*VALUES\s*([\s\S]*?);/gi;
  let m: RegExpExecArray | null;

  while ((m = stmtRegex.exec(input)) !== null) {
    const cols = m[1]
      .split(",")
      .map((c) => c.trim().replace(/^[`"\[]|[`"\]]$/g, ""));
    const tuplesStr = m[2].trim();

    // Parse one or more (...), (...) value tuples
    let depth = 0;
    let inSingle = false;
    let start = -1;
    for (let i = 0; i < tuplesStr.length; i++) {
      const ch = tuplesStr[i];
      const next = tuplesStr[i + 1];
      if (inSingle) {
        if (ch === "'" && next === "'") i++;
        else if (ch === "'") inSingle = false;
      } else if (ch === "'") {
        inSingle = true;
      } else if (ch === "(") {
        if (depth === 0) start = i + 1;
        depth++;
      } else if (ch === ")") {
        depth--;
        if (depth === 0 && start >= 0) {
          const vals = splitSqlValues(tuplesStr.slice(start, i));
          const row: DataRow = {};
          for (let c = 0; c < cols.length; c++) {
            row[cols[c]] = parseScalar(vals[c] ?? "NULL");
          }
          rows.push(row);
          start = -1;
        }
      }
    }
  }

  return { columns: collectColumns(rows), rows };
}

function parseMarkdownTableDataset(input: string): ParsedDataset {
  const lines = input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes("|"));
  if (lines.length < 2) return { columns: [], rows: [] };

  const splitLine = (line: string): string[] => {
    const stripped = line.replace(/^\|/, "").replace(/\|$/, "");
    return stripped.split("|").map((s) => s.trim());
  };

  const headers = splitLine(lines[0]);
  const startIdx = /^[\s|:-]+$/.test(lines[1]) ? 2 : 1;
  const rows: DataRow[] = [];

  for (let i = startIdx; i < lines.length; i++) {
    const cells = splitLine(lines[i]);
    const row: DataRow = {};
    for (let c = 0; c < headers.length; c++) {
      row[headers[c]] = parseScalar(cells[c] ?? "");
    }
    rows.push(row);
  }

  return { columns: headers, rows };
}

function parseHtmlTableDataset(input: string): ParsedDataset {
  const trMatches = Array.from(input.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi));
  if (trMatches.length === 0) return { columns: [], rows: [] };

  const extractCells = (trHtml: string): string[] => {
    const cells = Array.from(trHtml.matchAll(/<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi));
    return cells.map((c) =>
      unescapeXml(c[1].replace(/<[^>]+>/g, "").trim())
    );
  };

  const headers = extractCells(trMatches[0][1]);
  const rows: DataRow[] = [];
  for (let i = 1; i < trMatches.length; i++) {
    const cells = extractCells(trMatches[i][1]);
    if (cells.length === 0) continue;
    const row: DataRow = {};
    for (let c = 0; c < headers.length; c++) {
      row[headers[c]] = parseScalar(cells[c] ?? "");
    }
    rows.push(row);
  }

  return { columns: headers, rows };
}

export function parseDataset(
  input: string,
  format: DataFormat,
  delimiterOption: "," | ";" | "\t" | "auto" = "auto"
): ParsedDataset {
  const trimmed = input.trim();
  if (!trimmed) return { columns: [], rows: [] };

  switch (format) {
    case "json":
      return parseJsonDataset(trimmed);
    case "csv": {
      const d =
        delimiterOption === "auto"
          ? detectCsvDelimiter(trimmed)
          : delimiterOption;
      return parseDelimited(trimmed, d);
    }
    case "tsv":
      return parseDelimited(trimmed, "\t");
    case "yaml":
      return parseYamlDataset(trimmed);
    case "xml":
      return parseXmlDataset(trimmed);
    case "sql":
      return parseSqlDataset(trimmed);
    case "markdown":
      return parseMarkdownTableDataset(trimmed);
    case "html":
      return parseHtmlTableDataset(trimmed);
  }
}

function filterDataset(
  dataset: ParsedDataset,
  options: DataFormatOptions
): ParsedDataset {
  const cols =
    options.selectedColumns && options.selectedColumns.length > 0
      ? options.selectedColumns.filter((c) => dataset.columns.includes(c))
      : dataset.columns;

  const q = (options.filterQuery ?? "").trim().toLowerCase();
  const filteredRows = dataset.rows
    .filter((row) => {
      if (!q) return true;
      return cols.some((c) =>
        String(row[c] ?? "")
          .toLowerCase()
          .includes(q)
      );
    })
    .map((row) => {
      const next: DataRow = {};
      for (const c of cols) next[c] = row[c] ?? null;
      return next;
    });

  return {
    columns: cols,
    rows: filteredRows,
    detectedDelimiter: dataset.detectedDelimiter,
  };
}

function serializeCsvCell(val: unknown, delim: string): string {
  if (val === null || val === undefined) return "";
  const str = typeof val === "object" ? JSON.stringify(val) : String(val);
  if (
    str.includes(delim) ||
    str.includes('"') ||
    str.includes("\n") ||
    str.includes("\r")
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function serializeYamlValue(val: unknown): string {
  if (val === null || val === undefined) return "null";
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  const str = typeof val === "object" ? JSON.stringify(val) : String(val);
  if (
    str === "" ||
    /^(true|false|null|~|-?\d+(\.\d+)?)$/i.test(str) ||
    /[:#\n\r"'{}\[\],&*?|>!%@`]/.test(str) ||
    str.startsWith(" ") ||
    str.endsWith(" ")
  ) {
    return `"${str.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;
  }
  return str;
}

function serializeSqlValue(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  if (typeof val === "boolean") return val ? "TRUE" : "FALSE";
  const str = typeof val === "object" ? JSON.stringify(val) : String(val);
  return `'${str.replace(/'/g, "''")}'`;
}

export function serializeDataset(
  rawDataset: ParsedDataset,
  target: DataFormat,
  options: DataFormatOptions = {}
): string {
  const dataset = filterDataset(rawDataset, options);
  const pretty = options.pretty ?? true;
  const cols = dataset.columns;
  const rows = dataset.rows;

  switch (target) {
    case "json":
      return pretty ? JSON.stringify(rows, null, 2) : JSON.stringify(rows);

    case "csv":
    case "tsv": {
      const delim =
        target === "tsv"
          ? "\t"
          : options.delimiter && options.delimiter !== "auto"
            ? options.delimiter
            : ",";
      if (cols.length === 0) return "";
      const head = cols.map((c) => serializeCsvCell(c, delim)).join(delim);
      const body = rows.map((row) =>
        cols.map((c) => serializeCsvCell(row[c], delim)).join(delim)
      );
      return [head, ...body].join("\n");
    }

    case "yaml": {
      if (rows.length === 0) return "[]";
      return rows
        .map((row) =>
          cols
            .map((c, idx) => {
              const prefix = idx === 0 ? "- " : "  ";
              return `${prefix}${c}: ${serializeYamlValue(row[c])}`;
            })
            .join("\n")
        )
        .join("\n");
    }

    case "xml": {
      const rootTag = (options.xmlRoot || "kayitlar").replace(/[^a-zA-Z0-9_-]/g, "") || "kayitlar";
      const itemTag = (options.xmlItem || "kayit").replace(/[^a-zA-Z0-9_-]/g, "") || "kayit";
      const nl = pretty ? "\n" : "";
      const i1 = pretty ? "  " : "";
      const i2 = pretty ? "    " : "";
      const items = rows.map((row) => {
        const fields = cols
          .map((c) => {
            const tag = c.replace(/[^a-zA-Z0-9_-]/g, "_") || "alan";
            const val = row[c] === null || row[c] === undefined ? "" : String(row[c]);
            return `${i2}<${tag}>${escapeXml(val)}</${tag}>`;
          })
          .join(nl);
        return `${i1}<${itemTag}>${nl}${fields}${nl}${i1}</${itemTag}>`;
      });
      return `<?xml version="1.0" encoding="UTF-8"?>${nl}<${rootTag}>${nl}${items.join(nl)}${nl}</${rootTag}>`;
    }

    case "sql": {
      const table = (options.tableName || "veriler").replace(/[^a-zA-Z0-9_]/g, "_") || "veriler";
      if (cols.length === 0 || rows.length === 0) return "";
      const colList = cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(", ");
      return rows
        .map((row) => {
          const vals = cols.map((c) => serializeSqlValue(row[c])).join(", ");
          return `INSERT INTO ${table} (${colList}) VALUES (${vals});`;
        })
        .join("\n");
    }

    case "markdown": {
      if (cols.length === 0) return "";
      const esc = (v: unknown) =>
        String(v ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
      const header = `| ${cols.map(esc).join(" | ")} |`;
      const sep = `| ${cols.map(() => "---").join(" | ")} |`;
      const body = rows.map((r) => `| ${cols.map((c) => esc(r[c])).join(" | ")} |`);
      return [header, sep, ...body].join("\n");
    }

    case "html": {
      const nl = pretty ? "\n" : "";
      const ind = pretty ? "  " : "";
      const ths = cols.map((c) => `<th>${escapeXml(c)}</th>`).join("");
      const trs = rows
        .map((r) => {
          const tds = cols
            .map((c) => `<td>${escapeXml(String(r[c] ?? ""))}</td>`)
            .join("");
          return `${ind}${ind}<tr>${tds}</tr>`;
        })
        .join(nl);
      return `<table>${nl}${ind}<thead>${nl}${ind}${ind}<tr>${ths}</tr>${nl}${ind}</thead>${nl}${ind}<tbody>${nl}${trs}${nl}${ind}</tbody>${nl}</table>`;
    }
  }
}

export function convertData(
  input: string,
  from: DataFormat,
  to: DataFormat,
  options: DataFormatOptions = {}
): { output: string; dataset: ParsedDataset } {
  const dataset = parseDataset(input, from, options.delimiter ?? "auto");
  const output = serializeDataset(dataset, to, options);
  return { output, dataset };
}
