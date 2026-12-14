import { encodeBmp24 } from "./bmpEncoder";
import { encodeIco } from "./icoEncoder";
import { slugifyFilename } from "./slugify";
import { createZip, type ZipInputEntry } from "./zipEngine";

export type ImageTargetFormat = "png" | "jpg" | "webp" | "bmp" | "svg";

export interface ImageConvertOptions {
  targetFormat: ImageTargetFormat;
  quality: number; // 10..100
  maxWidth?: number;
  maxHeight?: number;
  exactSize?: boolean;
  preserveTransparency: boolean;
  backgroundColor: string;
  stripExif: boolean;
  slugifyName: boolean;
}

export interface ConvertedImageResult {
  originalName: string;
  outputName: string;
  originalBytes: number;
  outputBytes: number;
  width: number;
  height: number;
  mime: string;
  blob: Blob;
  bytes: Uint8Array;
  previewUrl: string;
}

function getMime(fmt: ImageTargetFormat): string {
  switch (fmt) {
    case "png":
      return "image/png";
    case "jpg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "bmp":
      return "image/bmp";
    case "svg":
      return "image/svg+xml";
  }
}

async function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Görsel dosyası tarayıcıda açılamadı."));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function resolveDimensions(
  naturalW: number,
  naturalH: number,
  maxWidth?: number,
  maxHeight?: number,
  exactSize?: boolean
): { width: number; height: number } {
  const nw = Math.max(1, naturalW || 512);
  const nh = Math.max(1, naturalH || 512);

  if (exactSize && maxWidth && maxHeight) {
    return {
      width: Math.max(16, Math.min(4096, Math.round(maxWidth))),
      height: Math.max(16, Math.min(4096, Math.round(maxHeight))),
    };
  }

  if (exactSize && maxWidth && !maxHeight) {
    const scale = maxWidth / nw;
    return {
      width: Math.max(16, Math.min(4096, Math.round(maxWidth))),
      height: Math.max(16, Math.min(4096, Math.round(nh * scale))),
    };
  }

  let w = nw;
  let h = nh;

  if (maxWidth && w > maxWidth) {
    const ratio = maxWidth / w;
    w = maxWidth;
    h = Math.round(h * ratio);
  }
  if (maxHeight && h > maxHeight) {
    const ratio = maxHeight / h;
    h = maxHeight;
    w = Math.round(w * ratio);
  }

  return {
    width: Math.max(1, Math.min(4096, Math.round(w))),
    height: Math.max(1, Math.min(4096, Math.round(h))),
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (!b) reject(new Error(`${mime} kodlaması başarısız oldu.`));
        else resolve(b);
      },
      mime,
      quality
    );
  });
}

export async function convertImageFile(
  file: File,
  options: ImageConvertOptions
): Promise<ConvertedImageResult> {
  const isSvgInput =
    file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg");

  const img = await loadImageElement(file);
  const { width, height } = resolveDimensions(
    img.naturalWidth || 512,
    img.naturalHeight || 512,
    options.maxWidth,
    options.maxHeight,
    options.exactSize || isSvgInput
  );

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D bağlamı oluşturulamadı.");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const needsFill =
    !options.preserveTransparency ||
    options.targetFormat === "jpg" ||
    options.targetFormat === "bmp";

  if (needsFill) {
    ctx.fillStyle = options.backgroundColor || "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }

  ctx.drawImage(img, 0, 0, width, height);

  let bytes: Uint8Array;
  let mime = getMime(options.targetFormat);

  if (options.targetFormat === "bmp") {
    const imgData = ctx.getImageData(0, 0, width, height);
    bytes = encodeBmp24(imgData.data, width, height);
  } else if (options.targetFormat === "svg") {
    const pngBlob = await canvasToBlob(canvas, "image/png");
    const pngArr = new Uint8Array(await pngBlob.arrayBuffer());
    let bin = "";
    for (let i = 0; i < pngArr.length; i++) bin += String.fromCharCode(pngArr[i]);
    const b64 = btoa(bin);
    const svgXml = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n  <image width="${width}" height="${height}" href="data:image/png;base64,${b64}"/>\n</svg>\n`;
    bytes = new TextEncoder().encode(svgXml);
  } else {
    const q = Math.max(0.1, Math.min(1, options.quality / 100));
    const blob = await canvasToBlob(
      canvas,
      mime,
      options.targetFormat === "png" ? undefined : q
    );
    bytes = new Uint8Array(await blob.arrayBuffer());
  }

  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const outBlob = new Blob([copy], { type: mime });
  const previewUrl = URL.createObjectURL(outBlob);

  const baseName = file.name.replace(/\.[^.]+$/, "");
  const outputName = options.slugifyName
    ? slugifyFilename(file.name, options.targetFormat)
    : `${baseName}.${options.targetFormat}`;

  return {
    originalName: file.name,
    outputName,
    originalBytes: file.size,
    outputBytes: bytes.length,
    width,
    height,
    mime,
    blob: outBlob,
    bytes,
    previewUrl,
  };
}

export async function generateFaviconPwaPack(
  file: File,
  appName = "BozkırEdu Uygulaması",
  themeColor = "#000000"
): Promise<{ zipBytes: Uint8Array; files: Array<{ name: string; size: number }> }> {
  const img = await loadImageElement(file);
  const sizes = [16, 32, 48, 180, 192, 512];
  const pngMap = new Map<number, Uint8Array>();

  const side = Math.min(img.naturalWidth || 512, img.naturalHeight || 512);
  const sx = Math.floor(((img.naturalWidth || side) - side) / 2);
  const sy = Math.floor(((img.naturalHeight || side) - side) / 2);

  for (const s of sizes) {
    const canvas = document.createElement("canvas");
    canvas.width = s;
    canvas.height = s;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas oluşturulamadı.");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, side, side, 0, 0, s, s);
    const b = await canvasToBlob(canvas, "image/png");
    pngMap.set(s, new Uint8Array(await b.arrayBuffer()));
  }

  const icoBytes = encodeIco([
    { width: 16, height: 16, pngBytes: pngMap.get(16)! },
    { width: 32, height: 32, pngBytes: pngMap.get(32)! },
    { width: 48, height: 48, pngBytes: pngMap.get(48)! },
  ]);

  const manifestJson = JSON.stringify(
    {
      name: appName,
      short_name: appName.slice(0, 14),
      start_url: "/",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: themeColor,
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
      ],
    },
    null,
    2
  );

  const htmlSnippet = `<link rel="icon" href="/favicon.ico" sizes="any" />
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
<link rel="manifest" href="/manifest.webmanifest" />
<meta name="theme-color" content="${themeColor}" />
`;

  const enc = new TextEncoder();
  const entries: ZipInputEntry[] = [
    { name: "favicon.ico", data: icoBytes },
    { name: "favicon-16x16.png", data: pngMap.get(16)! },
    { name: "favicon-32x32.png", data: pngMap.get(32)! },
    { name: "apple-touch-icon.png", data: pngMap.get(180)! },
    { name: "icon-192.png", data: pngMap.get(192)! },
    { name: "icon-512.png", data: pngMap.get(512)! },
    { name: "manifest.webmanifest", data: enc.encode(manifestJson) },
    { name: "head-snippet.html", data: enc.encode(htmlSnippet) },
  ];

  const zipBytes = await createZip(entries, { compress: true });
  return {
    zipBytes,
    files: entries.map((e) => ({ name: e.name, size: e.data.length })),
  };
}
