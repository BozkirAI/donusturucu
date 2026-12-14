export interface PdfImagePage {
  kind: "jpeg";
  jpegBytes: Uint8Array;
  width: number;
  height: number;
  caption?: string;
}

export interface PdfTextPage {
  kind: "text";
  title?: string;
  lines: string[];
}

export type PdfPageInput = PdfImagePage | PdfTextPage;

const A4_W = 595.28;
const A4_H = 841.89;

// WinAnsi safe fallback for standard Helvetica PDF font in Node/text mode
function toPdfWinAnsi(str: string): string {
  const map: Record<string, string> = {
    ğ: "g",
    Ğ: "G",
    ş: "s",
    Ş: "S",
    ı: "i",
    İ: "I",
    ç: "c",
    Ç: "C",
    ö: "o",
    Ö: "O",
    ü: "u",
    Ü: "U",
    "—": "-",
    "–": "-",
    "…": "...",
    "“": '"',
    "”": '"',
    "‘": "'",
    "’": "'",
  };
  return str
    .replace(/[ğĞşŞıİçÇöÖüÜ—–…“”‘’]/g, (c) => map[c] ?? "?")
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

export function wrapTextToLines(text: string, maxChars = 78): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r\n/g, "\n").split("\n")) {
    if (!para.trim()) {
      out.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let line = "";
    for (const w of words) {
      if ((line ? line.length + 1 : 0) + w.length > maxChars) {
        if (line) out.push(line);
        line = w;
      } else {
        line = line ? `${line} ${w}` : w;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

/**
 * Pure TypeScript PDF 1.4 binary builder producing A4 pages
 * from JPEG images and/or wrapped text pages.
 */
export function buildA4Pdf(pages: PdfPageInput[]): Uint8Array {
  if (pages.length === 0) {
    throw new Error("PDF oluşturmak için en az bir sayfa gerekli.");
  }

  const enc = new TextEncoder();
  const objects: Array<Uint8Array> = [];

  const addObj = (content: string | Uint8Array): number => {
    const id = objects.length + 1;
    const bytes = typeof content === "string" ? enc.encode(content) : content;
    objects.push(bytes);
    return id;
  };

  // Reserve slots: 1 = Catalog, 2 = Pages, 3 = Helvetica font
  const catalogId = addObj("");
  const pagesId = addObj("");
  const fontId = addObj(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
  );

  const pageIds: number[] = [];

  for (const page of pages) {
    if (page.kind === "jpeg") {
      const margin = 36;
      const availW = A4_W - margin * 2;
      const availH = A4_H - margin * 2 - (page.caption ? 24 : 0);
      const scale = Math.min(availW / page.width, availH / page.height, 1);
      const drawW = page.width * scale;
      const drawH = page.height * scale;
      const x = (A4_W - drawW) / 2;
      const y = (A4_H - drawH) / 2 + (page.caption ? 10 : 0);

      // Image XObject stream
      const imgHead = enc.encode(
        `<< /Type /XObject /Subtype /Image /Width ${Math.round(page.width)} /Height ${Math.round(page.height)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`
      );
      const imgTail = enc.encode("\nendstream");
      const imgObj = new Uint8Array(
        imgHead.length + page.jpegBytes.length + imgTail.length
      );
      imgObj.set(imgHead, 0);
      imgObj.set(page.jpegBytes, imgHead.length);
      imgObj.set(imgTail, imgHead.length + page.jpegBytes.length);
      const imgId = addObj(imgObj);

      let streamStr = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im0 Do\nQ\n`;
      if (page.caption) {
        streamStr += `BT\n/F1 10 Tf\n36 28 Td\n(${toPdfWinAnsi(page.caption)}) Tj\nET\n`;
      }
      const streamBytes = enc.encode(streamStr);
      const contentId = addObj(
        `<< /Length ${streamBytes.length} >>\nstream\n${streamStr}endstream`
      );

      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /Font << /F1 ${fontId} 0 R >> /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`
      );
      pageIds.push(pageId);
    } else {
      let y = A4_H - 54;
      const cmds: string[] = ["BT"];
      if (page.title) {
        cmds.push(`/F1 16 Tf`);
        cmds.push(`48 ${y.toFixed(2)} Td`);
        cmds.push(`(${toPdfWinAnsi(page.title)}) Tj`);
        y -= 28;
        cmds.push(`0 -28 Td`);
      } else {
        cmds.push(`48 ${y.toFixed(2)} Td`);
      }
      cmds.push(`/F1 11 Tf`);
      cmds.push(`16 TL`);
      for (const line of page.lines) {
        cmds.push(`(${toPdfWinAnsi(line)}) Tj`);
        cmds.push(`T*`);
      }
      cmds.push("ET\n");
      const streamStr = cmds.join("\n");
      const contentId = addObj(
        `<< /Length ${enc.encode(streamStr).length} >>\nstream\n${streamStr}endstream`
      );
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
      );
      pageIds.push(pageId);
    }
  }

  objects[catalogId - 1] = enc.encode(
    `<< /Type /Catalog /Pages ${pagesId} 0 R >>`
  );
  objects[pagesId - 1] = enc.encode(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`
  );

  // Assemble PDF with exact byte offsets
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  const header = enc.encode("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");
  chunks.push(header);
  let cursor = header.length;

  for (let i = 0; i < objects.length; i++) {
    offsets.push(cursor);
    const prefix = enc.encode(`${i + 1} 0 obj\n`);
    const suffix = enc.encode("\nendobj\n");
    chunks.push(prefix, objects[i], suffix);
    cursor += prefix.length + objects[i].length + suffix.length;
  }

  const xrefOffset = cursor;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(enc.encode(xref));

  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const result = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    result.set(c, pos);
    pos += c.length;
  }
  return result;
}

/**
 * Renders Unicode Turkish text cleanly onto an A4 high-DPI Canvas JPEG page in the browser
 * so Turkish glyphs (ğ, ş, ı, İ, ö, ü, ç) render with crisp fidelity in any PDF viewer.
 */
export async function renderTurkishTextPageToJpeg(
  title: string,
  text: string
): Promise<PdfImagePage> {
  const width = 1240;
  const height = 1754;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas bağlamı oluşturulamadı.");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#000000";
  ctx.font = "700 38px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(title || "BozkırEdu Belge", 96, 128);

  ctx.fillStyle = "#d4d4d4";
  ctx.fillRect(96, 152, width - 192, 2);

  ctx.fillStyle = "#171717";
  ctx.font = "400 24px 'Plus Jakarta Sans', system-ui, sans-serif";
  const lines = wrapTextToLines(text, 74);
  let y = 208;
  for (const line of lines) {
    if (y > height - 110) break;
    ctx.fillText(line, 96, y);
    y += 38;
  }

  ctx.fillStyle = "#666666";
  ctx.font = "400 18px ui-monospace, monospace";
  ctx.fillText("BozkırEdu Dönüştür — Yerel A4 PDF Çıktısı", 96, height - 54);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("JPEG çıktısı üretilemedi."))),
      "image/jpeg",
      0.92
    );
  });
  return {
    kind: "jpeg",
    jpegBytes: new Uint8Array(await blob.arrayBuffer()),
    width,
    height,
  };
}
