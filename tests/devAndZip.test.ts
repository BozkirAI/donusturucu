import { describe, expect, it } from "vitest";
import {
  base64ToText,
  computeHashHex,
  oklchToRgb,
  rgbToAllColors,
  textToBase64,
  verifyChecksum,
} from "../src/engines/devEngine";
import {
  htmlToMarkdown,
  markdownOrHtmlToPlainText,
  markdownToStyledHtml,
} from "../src/engines/docEngine";
import {
  createZip,
  extractZipEntry,
  inspectZip,
} from "../src/engines/zipEngine";

describe("Developer Studio — SHA-256 checksum, Base64, Color spaces", () => {
  it("computes exact NIST SHA-256 test vector and verifies checksums", async () => {
    const hash = await computeHashHex("abc", "SHA-256");
    expect(hash).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    expect(verifyChecksum(hash, hash.toUpperCase())).toBe(true);
    expect(verifyChecksum(hash, "000000")).toBe(false);
  });

  it("round-trips UTF-8 Turkish text through Base64 and color spaces through OKLCH", () => {
    const text = "BozkırEdu Dönüştür — ğüşiöçİĞÜŞÖÇ";
    expect(base64ToText(textToBase64(text))).toBe(text);

    const color = rgbToAllColors(13, 122, 67);
    expect(color.hex).toBe("#0D7A43");
    const [r, g, b] = oklchToRgb(color.okL, color.okC, color.okH);
    expect(Math.abs(r - 13)).toBeLessThanOrEqual(2);
    expect(Math.abs(g - 122)).toBeLessThanOrEqual(2);
    expect(Math.abs(b - 67)).toBeLessThanOrEqual(2);
  });

  it("converts Markdown <-> Styled HTML <-> Plain Text", () => {
    const md = "# Başlık\n\nMerhaba **BozkırEdu** ve `kod`.";
    const html = markdownToStyledHtml(md, "Test");
    expect(html).toContain("<h1>Başlık</h1>");
    expect(html).toContain("<strong>BozkırEdu</strong>");
    const backMd = htmlToMarkdown(html);
    expect(backMd).toContain("# Başlık");
    expect(backMd).toContain("**BozkırEdu**");
    expect(markdownOrHtmlToPlainText(md)).toBe("Başlık\n\nMerhaba BozkırEdu ve kod.");
  });
});

describe("Local ZIP Engine — pack, inspect, and extract round-trip", () => {
  it("creates, inspects, and extracts UTF-8 Turkish named files with CRC-32 integrity", async () => {
    const enc = new TextEncoder();
    const dec = new TextDecoder();

    const longRepetitive = "BozkırEdu yerel ZIP sıkıştırma testi. ".repeat(60);
    const tinyContent = "Kısa dosya";
    const binaryPayload = new Uint8Array([0, 1, 2, 255, 128, 64, 32, 16]);

    const zipBytes = await createZip(
      [
        { name: "raporlar/özet-2026.txt", data: enc.encode(longRepetitive) },
        { name: "kısa.txt", data: enc.encode(tinyContent) },
        { name: "ikili/veri.bin", data: binaryPayload },
      ],
      { compress: true }
    );

    // Must start with PK\x03\x04
    expect(zipBytes[0]).toBe(0x50);
    expect(zipBytes[1]).toBe(0x4b);

    const entries = inspectZip(zipBytes);
    expect(entries).toHaveLength(3);
    expect(entries.map((e) => e.name)).toEqual([
      "raporlar/özet-2026.txt",
      "kısa.txt",
      "ikili/veri.bin",
    ]);
    // Long repetitive file should deflate significantly smaller
    expect(entries[0].compressedSize).toBeLessThan(entries[0].uncompressedSize);

    const out0 = await extractZipEntry(zipBytes, entries[0]);
    expect(dec.decode(out0)).toBe(longRepetitive);

    const out1 = await extractZipEntry(zipBytes, entries[1]);
    expect(dec.decode(out1)).toBe(tinyContent);

    const out2 = await extractZipEntry(zipBytes, entries[2]);
    expect(Array.from(out2)).toEqual(Array.from(binaryPayload));
  });
});
