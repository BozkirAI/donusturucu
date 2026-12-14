import { describe, expect, it } from "vitest";
import { encodeBmp24 } from "../src/engines/bmpEncoder";
import { hasJpegMetadata, stripJpegExif } from "../src/engines/exifStrip";
import { encodeIco } from "../src/engines/icoEncoder";
import { buildA4Pdf } from "../src/engines/pdfGenerator";
import {
  createSampleChordWav,
  encodeWavPcm,
  mixChannels,
  normalizeChannels,
} from "../src/engines/wavEncoder";

describe("Binary headers & encoders (ICO, WAV, BMP, EXIF, PDF)", () => {
  it("produces a valid multi-frame binary ICO header with exact offsets", () => {
    const fakePng16 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
    const fakePng32 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 5, 6, 7, 8, 9, 10]);
    const fakePng256 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 11, 12]);

    const ico = encodeIco([
      { width: 16, height: 16, pngBytes: fakePng16 },
      { width: 32, height: 32, pngBytes: fakePng32 },
      { width: 256, height: 256, pngBytes: fakePng256 },
    ]);
    const view = new DataView(ico.buffer);

    // ICONDIR: 00 00 01 00 03 00
    expect(view.getUint16(0, true)).toBe(0);
    expect(view.getUint16(2, true)).toBe(1);
    expect(view.getUint16(4, true)).toBe(3);

    // Entry 0 (16x16) starts right after 6 + 3*16 = 54 bytes
    expect(ico[6]).toBe(16);
    expect(ico[7]).toBe(16);
    expect(view.getUint32(6 + 8, true)).toBe(fakePng16.length);
    expect(view.getUint32(6 + 12, true)).toBe(54);

    // Entry 1 (32x32)
    expect(ico[22]).toBe(32);
    expect(view.getUint32(22 + 12, true)).toBe(54 + fakePng16.length);

    // Entry 2 (256x256 encodes as 0 per ICO spec)
    expect(ico[38]).toBe(0);
    expect(ico[39]).toBe(0);
    expect(view.getUint32(38 + 12, true)).toBe(54 + fakePng16.length + fakePng32.length);
  });

  it("writes standard 16-bit and 24-bit PCM WAV RIFF/WAVE headers", () => {
    const chL = new Float32Array([0, 0.5, -0.5, 1.0]);
    const chR = new Float32Array([0, -0.5, 0.5, -1.0]);

    const wav16 = encodeWavPcm({
      channels: [chL, chR],
      sampleRate: 48000,
      bitDepth: 16,
    });
    const v16 = new DataView(wav16.buffer);
    const ascii = (arr: Uint8Array, s: number, l: number) =>
      String.fromCharCode(...arr.subarray(s, s + l));

    expect(ascii(wav16, 0, 4)).toBe("RIFF");
    expect(ascii(wav16, 8, 4)).toBe("WAVE");
    expect(ascii(wav16, 12, 4)).toBe("fmt ");
    expect(ascii(wav16, 36, 4)).toBe("data");
    expect(v16.getUint16(20, true)).toBe(1); // PCM
    expect(v16.getUint16(22, true)).toBe(2); // Stereo
    expect(v16.getUint32(24, true)).toBe(48000);
    expect(v16.getUint16(34, true)).toBe(16);
    expect(v16.getUint32(40, true)).toBe(4 * 2 * 2); // 4 frames * 2 ch * 2 bytes

    // 24-bit mono
    const mono = mixChannels([chL, chR], 1);
    const norm = normalizeChannels(mono, 0.95);
    const wav24 = encodeWavPcm({
      channels: norm.channels,
      sampleRate: 44100,
      bitDepth: 24,
    });
    const v24 = new DataView(wav24.buffer);
    expect(v24.getUint16(22, true)).toBe(1); // Mono
    expect(v24.getUint32(24, true)).toBe(44100);
    expect(v24.getUint16(34, true)).toBe(24);
    expect(v24.getUint32(40, true)).toBe(4 * 1 * 3); // 4 frames * 1 ch * 3 bytes

    // Sample chord WAV is valid and non-empty
    const sample = createSampleChordWav(22050, 0.25);
    expect(ascii(sample, 0, 4)).toBe("RIFF");
    expect(sample.length).toBeGreaterThan(44);
  });

  it("writes a valid 24-bit BMP header", () => {
    const rgba = new Uint8ClampedArray(2 * 2 * 4).fill(255);
    const bmp = encodeBmp24(rgba, 2, 2);
    const v = new DataView(bmp.buffer);
    expect(bmp[0]).toBe(0x42); // B
    expect(bmp[1]).toBe(0x4d); // M
    expect(v.getInt32(18, true)).toBe(2);
    expect(v.getInt32(22, true)).toBe(2);
    expect(v.getUint16(28, true)).toBe(24);
  });

  it("strips APP1 EXIF segment from JPEG byte streams while preserving image scan", () => {
    // Minimal synthetic JPEG: SOI + APP1(Exif) + SOS + payload + EOI
    const fakeJpeg = new Uint8Array([
      0xff, 0xd8, // SOI
      0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // APP1 Exif
      0xff, 0xda, 0x00, 0x04, 0x11, 0x22, 0xaa, 0xbb, // SOS + scan
      0xff, 0xd9, // EOI
    ]);
    expect(hasJpegMetadata(fakeJpeg)).toBe(true);
    const stripped = stripJpegExif(fakeJpeg);
    expect(hasJpegMetadata(stripped)).toBe(false);
    expect(stripped[0]).toBe(0xff);
    expect(stripped[1]).toBe(0xd8);
    expect(stripped[2]).toBe(0xff);
    expect(stripped[3]).toBe(0xda);
    expect(stripped[stripped.length - 2]).toBe(0xff);
    expect(stripped[stripped.length - 1]).toBe(0xd9);
  });

  it("generates a structurally valid A4 PDF 1.4 binary document", () => {
    const pdf = buildA4Pdf([
      { kind: "text", title: "BozkırEdu Test", lines: ["Merhaba dünya", "İkinci satır"] },
    ]);
    const str = new TextDecoder("latin1").decode(pdf);
    expect(str.startsWith("%PDF-1.4")).toBe(true);
    expect(str).toContain("/MediaBox [0 0 595.28 841.89]");
    expect(str).toContain("xref");
    expect(str.trimEnd().endsWith("%%EOF")).toBe(true);
  });
});
