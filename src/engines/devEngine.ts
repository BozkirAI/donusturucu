export type HashAlgorithm = "SHA-256" | "SHA-384" | "SHA-512";

export async function computeHashHex(
  data: Uint8Array | string,
  algorithm: HashAlgorithm = "SHA-256"
): Promise<string> {
  const bytes =
    typeof data === "string" ? new TextEncoder().encode(data) : data;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest(algorithm, copy);
  const arr = new Uint8Array(digest);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function verifyChecksum(actualHex: string, expectedHex: string): boolean {
  const a = actualHex.trim().toLowerCase().replace(/\s+/g, "");
  const b = expectedHex.trim().toLowerCase().replace(/\s+/g, "");
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    bin += String.fromCharCode(...slice);
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.trim().replace(/^data:[^;]+;base64,/i, "").replace(/\s+/g, "");
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function textToBase64(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text));
}

export function base64ToText(b64: string): string {
  return new TextDecoder("utf-8", { fatal: false }).decode(base64ToBytes(b64));
}

export function toDataUri(bytes: Uint8Array, mime: string): string {
  return `data:${mime || "application/octet-stream"};base64,${bytesToBase64(bytes)}`;
}

export function encodeHtmlEntities(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

export interface HexDumpRow {
  offset: string;
  hex: string[];
  ascii: string;
}

export function buildHexDump(
  bytes: Uint8Array,
  startOffset = 0,
  maxBytes = 512
): HexDumpRow[] {
  const rows: HexDumpRow[] = [];
  const end = Math.min(bytes.length, startOffset + maxBytes);
  for (let off = startOffset; off < end; off += 16) {
    const hex: string[] = [];
    let ascii = "";
    for (let i = 0; i < 16; i++) {
      if (off + i < end) {
        const b = bytes[off + i];
        hex.push(b.toString(16).toUpperCase().padStart(2, "0"));
        ascii += b >= 32 && b <= 126 ? String.fromCharCode(b) : ".";
      } else {
        hex.push("  ");
        ascii += " ";
      }
    }
    rows.push({
      offset: off.toString(16).toUpperCase().padStart(8, "0"),
      hex,
      ascii,
    });
  }
  return rows;
}

// Color space conversions: HEX <-> RGB <-> HSL <-> OKLCH
export interface ColorValues {
  hex: string;
  r: number;
  g: number;
  b: number;
  h: number;
  s: number;
  l: number;
  okL: number;
  okC: number;
  okH: number;
  contrastWhite: number;
  contrastBlack: number;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const clamped = clamp01(c);
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

function relativeLuminance(r: number, g: number, b: number): number {
  const R = srgbToLinear(r / 255);
  const G = srgbToLinear(g / 255);
  const B = srgbToLinear(b / 255);
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contrastRatio(l1: number, l2: number): number {
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

export function rgbToAllColors(rIn: number, gIn: number, bIn: number): ColorValues {
  const r = Math.max(0, Math.min(255, Math.round(rIn)));
  const g = Math.max(0, Math.min(255, Math.round(gIn)));
  const b = Math.max(0, Math.min(255, Math.round(bIn)));

  const hex =
    "#" +
    [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();

  // HSL
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case rn:
        h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
        break;
      case gn:
        h = ((bn - rn) / d + 2) * 60;
        break;
      case bn:
        h = ((rn - gn) / d + 4) * 60;
        break;
    }
  }

  // OKLab / OKLCH (Bjorn Ottosson)
  const lr = srgbToLinear(rn);
  const lg = srgbToLinear(gn);
  const lb = srgbToLinear(bn);

  const l_ = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m_ = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s_ = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  const okL = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const okA = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const okB = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const okC = Math.hypot(okA, okB);
  let okH = (Math.atan2(okB, okA) * 180) / Math.PI;
  if (okH < 0) okH += 360;

  const lum = relativeLuminance(r, g, b);
  return {
    hex,
    r,
    g,
    b,
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
    okL: Number((okL * 100).toFixed(2)),
    okC: Number(okC.toFixed(4)),
    okH: Number((okC < 1e-4 ? 0 : okH).toFixed(1)),
    contrastWhite: Number(contrastRatio(lum, 1).toFixed(2)),
    contrastBlack: Number(contrastRatio(lum, 0).toFixed(2)),
  };
}

export function hexToRgb(hexInput: string): [number, number, number] | null {
  const clean = hexInput.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

export function oklchToRgb(
  okLPercent: number,
  okC: number,
  okH: number
): [number, number, number] {
  const L = okLPercent / 100;
  const rad = (okH * Math.PI) / 180;
  const a = okC * Math.cos(rad);
  const b = okC * Math.sin(rad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  return [
    Math.round(linearToSrgb(lr) * 255),
    Math.round(linearToSrgb(lg) * 255),
    Math.round(linearToSrgb(lb) * 255),
  ];
}
