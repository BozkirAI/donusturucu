export type StudioTab =
  | "image"
  | "data"
  | "audio"
  | "doc"
  | "dev"
  | "pipeline";

export type DetectedCategory =
  | "image"
  | "data"
  | "audio"
  | "doc"
  | "archive"
  | "dev";

export interface DetectionResult {
  format: string;
  badge: string;
  mime: string;
  category: DetectedCategory;
  recommendedTab: StudioTab;
  method: "magic-bytes" | "content-heuristic" | "extension";
  hexSignature: string;
  targets: string[];
}

function toHexSignature(bytes: Uint8Array, len = 8): string {
  const slice = bytes.subarray(0, Math.min(len, bytes.length));
  return Array.from(slice)
    .map((b) => b.toString(16).toUpperCase().padStart(2, "0"))
    .join(" ");
}

function startsWithBytes(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

function asciiSlice(bytes: Uint8Array, start: number, len: number): string {
  if (bytes.length < start + len) return "";
  let out = "";
  for (let i = 0; i < len; i++) {
    out += String.fromCharCode(bytes[start + i]);
  }
  return out;
}

function looksLikeText(bytes: Uint8Array): boolean {
  const sample = bytes.subarray(0, Math.min(bytes.length, 512));
  if (sample.length === 0) return true;
  let binaryCount = 0;
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    if (b === 0) return false;
    if (b < 9 || (b > 13 && b < 32)) binaryCount++;
  }
  return binaryCount / sample.length < 0.08;
}

function detectTextFormat(
  text: string,
  ext: string,
  hexSignature: string
): DetectionResult {
  const trimmed = text.trim();

  if (trimmed.startsWith("<svg") || (trimmed.startsWith("<?xml") && trimmed.includes("<svg"))) {
    return {
      format: "svg",
      badge: "SVG",
      mime: "image/svg+xml",
      category: "image",
      recommendedTab: "image",
      method: "content-heuristic",
      hexSignature,
      targets: ["PNG", "WEBP", "JPG", "BMP", "PWA İkon Paketi"],
    };
  }

  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      JSON.parse(trimmed);
      return {
        format: "json",
        badge: "JSON",
        mime: "application/json",
        category: "data",
        recommendedTab: "data",
        method: "content-heuristic",
        hexSignature,
        targets: ["CSV", "TSV", "YAML", "XML", "SQL", "Markdown", "HTML"],
      };
    } catch {
      // continue heuristic
    }
  }

  if (/^<!doctype\s+html|^<html\b|^<table\b/i.test(trimmed)) {
    const isTableOnly = /^<table\b/i.test(trimmed);
    return {
      format: "html",
      badge: "HTML",
      mime: "text/html",
      category: isTableOnly ? "data" : "doc",
      recommendedTab: isTableOnly ? "data" : "doc",
      method: "content-heuristic",
      hexSignature,
      targets: isTableOnly
        ? ["JSON", "CSV", "YAML", "Markdown", "SQL"]
        : ["Markdown", "Düz Metin", "A4 PDF"],
    };
  }

  if (/^<\?xml\b|^<[a-zA-Z_][\w:.-]*[\s>]/.test(trimmed)) {
    return {
      format: "xml",
      badge: "XML",
      mime: "application/xml",
      category: "data",
      recommendedTab: "data",
      method: "content-heuristic",
      hexSignature,
      targets: ["JSON", "CSV", "YAML", "SQL", "Markdown", "HTML"],
    };
  }

  if (/^INSERT\s+INTO\s+/im.test(trimmed)) {
    return {
      format: "sql",
      badge: "SQL",
      mime: "application/sql",
      category: "data",
      recommendedTab: "data",
      method: "content-heuristic",
      hexSignature,
      targets: ["JSON", "CSV", "YAML", "XML", "Markdown", "HTML"],
    };
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (
    lines.length >= 2 &&
    lines[0].includes("|") &&
    /^\|?[\s:-]+\|/.test(lines[1])
  ) {
    return {
      format: "md-table",
      badge: "MD",
      mime: "text/markdown",
      category: "data",
      recommendedTab: "data",
      method: "content-heuristic",
      hexSignature,
      targets: ["JSON", "CSV", "YAML", "SQL", "HTML"],
    };
  }

  if (ext === "md" || ext === "markdown" || /^#{1,6}\s+/m.test(trimmed)) {
    return {
      format: "markdown",
      badge: "MD",
      mime: "text/markdown",
      category: "doc",
      recommendedTab: "doc",
      method: ext === "md" || ext === "markdown" ? "extension" : "content-heuristic",
      hexSignature,
      targets: ["Stilize HTML", "Düz Metin", "A4 PDF"],
    };
  }

  if (ext === "tsv" || (lines.length >= 2 && lines[0].includes("\t") && lines[1].includes("\t"))) {
    return {
      format: "tsv",
      badge: "TSV",
      mime: "text/tab-separated-values",
      category: "data",
      recommendedTab: "data",
      method: ext === "tsv" ? "extension" : "content-heuristic",
      hexSignature,
      targets: ["JSON", "CSV", "YAML", "XML", "SQL", "Markdown", "HTML"],
    };
  }

  if (
    ext === "csv" ||
    (lines.length >= 2 &&
      ((lines[0].split(",").length >= 2 && lines[1].split(",").length >= 2) ||
        (lines[0].split(";").length >= 2 && lines[1].split(";").length >= 2)))
  ) {
    return {
      format: "csv",
      badge: "CSV",
      mime: "text/csv",
      category: "data",
      recommendedTab: "data",
      method: ext === "csv" ? "extension" : "content-heuristic",
      hexSignature,
      targets: ["JSON", "TSV", "YAML", "XML", "SQL", "Markdown", "HTML"],
    };
  }

  if (ext === "yaml" || ext === "yml" || (/^[\w-]+\s*:\s*/m.test(trimmed) && lines.length >= 2)) {
    return {
      format: "yaml",
      badge: "YAML",
      mime: "application/yaml",
      category: "data",
      recommendedTab: "data",
      method: ext === "yaml" || ext === "yml" ? "extension" : "content-heuristic",
      hexSignature,
      targets: ["JSON", "CSV", "XML", "SQL", "Markdown", "HTML"],
    };
  }

  return {
    format: "txt",
    badge: "TXT",
    mime: "text/plain",
    category: "doc",
    recommendedTab: "doc",
    method: ext === "txt" ? "extension" : "content-heuristic",
    hexSignature,
    targets: ["A4 PDF", "Stilize HTML", "SHA-256 Özet", "Base64", "ZIP"],
  };
}

export function detectFileFormat(
  bytes: Uint8Array,
  filename = "",
  mime = ""
): DetectionResult {
  const hexSignature = toHexSignature(bytes, 8);
  const ext = filename.includes(".")
    ? filename.split(".").pop()!.toLowerCase()
    : "";

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return {
      format: "png",
      badge: "PNG",
      mime: "image/png",
      category: "image",
      recommendedTab: "image",
      method: "magic-bytes",
      hexSignature,
      targets: ["WEBP", "JPG", "BMP", "PWA İkon Paketi", "A4 PDF", "ZIP"],
    };
  }

  // JPEG: FF D8 FF
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
    return {
      format: "jpg",
      badge: "JPG",
      mime: "image/jpeg",
      category: "image",
      recommendedTab: "image",
      method: "magic-bytes",
      hexSignature,
      targets: ["WEBP", "PNG", "BMP", "EXIF Temizle", "A4 PDF", "ZIP"],
    };
  }

  // RIFF container: WEBP or WAV
  if (asciiSlice(bytes, 0, 4) === "RIFF" && bytes.length >= 12) {
    const sub = asciiSlice(bytes, 8, 4);
    if (sub === "WEBP") {
      return {
        format: "webp",
        badge: "WEBP",
        mime: "image/webp",
        category: "image",
        recommendedTab: "image",
        method: "magic-bytes",
        hexSignature,
        targets: ["PNG", "JPG", "BMP", "PWA İkon Paketi", "A4 PDF"],
      };
    }
    if (sub === "WAVE") {
      return {
        format: "wav",
        badge: "WAV",
        mime: "audio/wav",
        category: "audio",
        recommendedTab: "audio",
        method: "magic-bytes",
        hexSignature,
        targets: ["WAV 16-bit", "WAV 24-bit", "Mono Normalize", "48 kHz"],
      };
    }
  }

  // BMP: 42 4D
  if (startsWithBytes(bytes, [0x42, 0x4d])) {
    return {
      format: "bmp",
      badge: "BMP",
      mime: "image/bmp",
      category: "image",
      recommendedTab: "image",
      method: "magic-bytes",
      hexSignature,
      targets: ["WEBP", "PNG", "JPG", "A4 PDF"],
    };
  }

  // GIF: GIF87a / GIF89a
  if (asciiSlice(bytes, 0, 4) === "GIF8") {
    return {
      format: "gif",
      badge: "GIF",
      mime: "image/gif",
      category: "image",
      recommendedTab: "image",
      method: "magic-bytes",
      hexSignature,
      targets: ["PNG", "WEBP", "JPG"],
    };
  }

  // ICO: 00 00 01 00
  if (startsWithBytes(bytes, [0x00, 0x00, 0x01, 0x00])) {
    return {
      format: "ico",
      badge: "ICO",
      mime: "image/x-icon",
      category: "image",
      recommendedTab: "image",
      method: "magic-bytes",
      hexSignature,
      targets: ["PNG", "WEBP", "Hex İncele"],
    };
  }

  // ZIP: 50 4B 03 04 or 50 4B 05 06
  if (
    startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06])
  ) {
    return {
      format: "zip",
      badge: "ZIP",
      mime: "application/zip",
      category: "archive",
      recommendedTab: "doc",
      method: "magic-bytes",
      hexSignature,
      targets: ["Arşivi Aç", "SHA-256 Doğrula", "Hex İncele"],
    };
  }

  // PDF: %PDF-
  if (asciiSlice(bytes, 0, 5) === "%PDF-") {
    return {
      format: "pdf",
      badge: "PDF",
      mime: "application/pdf",
      category: "doc",
      recommendedTab: "dev",
      method: "magic-bytes",
      hexSignature,
      targets: ["SHA-256 Özet", "Base64 Data-URI", "Hex İncele", "ZIP Paketle"],
    };
  }

  // Audio signatures: MP3 (ID3 or frame sync), OGG (OggS), FLAC (fLaC), M4A/MP4 (ftyp)
  if (
    asciiSlice(bytes, 0, 3) === "ID3" ||
    startsWithBytes(bytes, [0xff, 0xfb]) ||
    startsWithBytes(bytes, [0xff, 0xf3]) ||
    startsWithBytes(bytes, [0xff, 0xf2])
  ) {
    return {
      format: "mp3",
      badge: "MP3",
      mime: "audio/mpeg",
      category: "audio",
      recommendedTab: "audio",
      method: "magic-bytes",
      hexSignature,
      targets: ["WAV 16-bit", "WAV 24-bit", "Mono / Normalize"],
    };
  }

  if (asciiSlice(bytes, 0, 4) === "OggS") {
    return {
      format: "ogg",
      badge: "OGG",
      mime: "audio/ogg",
      category: "audio",
      recommendedTab: "audio",
      method: "magic-bytes",
      hexSignature,
      targets: ["WAV 16-bit", "WAV 24-bit", "Mono / Normalize"],
    };
  }

  if (asciiSlice(bytes, 0, 4) === "fLaC") {
    return {
      format: "flac",
      badge: "FLAC",
      mime: "audio/flac",
      category: "audio",
      recommendedTab: "audio",
      method: "magic-bytes",
      hexSignature,
      targets: ["WAV 24-bit", "WAV 16-bit", "44.1 kHz"],
    };
  }

  if (asciiSlice(bytes, 4, 4) === "ftyp") {
    return {
      format: "m4a",
      badge: "M4A",
      mime: "audio/mp4",
      category: "audio",
      recommendedTab: "audio",
      method: "magic-bytes",
      hexSignature,
      targets: ["WAV 16-bit", "WAV 24-bit", "Mono"],
    };
  }

  // Text / structured data heuristics
  if (looksLikeText(bytes)) {
    const decoder = new TextDecoder("utf-8", { fatal: false });
    const snippet = decoder.decode(bytes.subarray(0, Math.min(bytes.length, 4096)));
    return detectTextFormat(snippet, ext, hexSignature);
  }

  // Fallback by MIME or extension
  if (mime.startsWith("audio/") || ["mp3", "wav", "ogg", "flac", "m4a", "aac"].includes(ext)) {
    return {
      format: ext || "audio",
      badge: (ext || "AUD").toUpperCase(),
      mime: mime || "audio/octet-stream",
      category: "audio",
      recommendedTab: "audio",
      method: "extension",
      hexSignature,
      targets: ["WAV 16-bit", "WAV 24-bit"],
    };
  }

  return {
    format: ext || "bin",
    badge: (ext || "BIN").toUpperCase().slice(0, 5),
    mime: mime || "application/octet-stream",
    category: "dev",
    recommendedTab: "dev",
    method: "extension",
    hexSignature,
    targets: ["SHA-256 Özet", "Hex İnceleyici", "Base64", "ZIP Paketle"],
  };
}

export async function inspectFileHeader(file: File): Promise<DetectionResult> {
  const slice = file.slice(0, Math.min(file.size, 4096));
  const buf = new Uint8Array(await slice.arrayBuffer());
  return detectFileFormat(buf, file.name, file.type);
}
