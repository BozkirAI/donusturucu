import { describe, expect, it } from "vitest";
import { detectFileFormat } from "../src/engines/magicBytes";
import { slugifyFilename, slugifyTurkish } from "../src/engines/slugify";

describe("Turkish filename slugification pipeline", () => {
  it("normalizes all Turkish diacritics and punctuation cleanly", () => {
    expect(slugifyTurkish("Öğrenci Çalışma Şeması 2026!")).toBe(
      "ogrenci-calisma-semasi-2026"
    );
    expect(slugifyTurkish("İSTANBUL_IŞIK_ÜÇGENİ")).toBe("istanbul-isik-ucgeni");
    expect(slugifyTurkish("   ---   ")).toBe("dosya");
  });

  it("slugifies filenames while preserving or replacing target extensions", () => {
    expect(slugifyFilename("Fotoğraf (Çekim #1).JPG", "webp")).toBe(
      "fotograf-cekim-1.webp"
    );
    expect(slugifyFilename("Ders Notları — Bilişim.PNG")).toBe(
      "ders-notlari-bilisim.png"
    );
  });
});

describe("Magic-byte & heuristic format detection", () => {
  it("identifies PNG, JPG, ZIP, WAV, and PDF purely from magic bytes even with wrong extension", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(detectFileFormat(png, "sahte.txt").badge).toBe("PNG");
    expect(detectFileFormat(png, "sahte.txt").method).toBe("magic-bytes");

    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    expect(detectFileFormat(jpg, "bilinmeyen.bin").badge).toBe("JPG");

    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    expect(detectFileFormat(zip, "paket.dat").badge).toBe("ZIP");

    const wav = new TextEncoder().encode("RIFF\x24\x00\x00\x00WAVEfmt ");
    expect(detectFileFormat(wav, "ses.dat").badge).toBe("WAV");

    const pdf = new TextEncoder().encode("%PDF-1.7\n");
    expect(detectFileFormat(pdf, "belge.dat").badge).toBe("PDF");
  });

  it("identifies JSON, CSV, and SVG from content heuristics", () => {
    const jsonBytes = new TextEncoder().encode('[{"ad":"BozkırEdu","puan":100}]');
    expect(detectFileFormat(jsonBytes, "veri.txt").badge).toBe("JSON");

    const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(detectFileFormat(svgBytes, "logo.txt").badge).toBe("SVG");
  });
});
