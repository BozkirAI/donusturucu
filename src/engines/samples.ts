import { createSampleChordWav } from "./wavEncoder";
import { createZip } from "./zipEngine";

export const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="64" fill="#000000"/>
  <rect x="36" y="36" width="440" height="440" rx="40" fill="none" stroke="#ffffff" stroke-width="6" stroke-dasharray="14 10" opacity="0.35"/>
  <path d="M132 172h148c44 0 76 26 76 66 0 28-16 49-41 58 31 9 49 32 49 64 0 46-36 74-86 74H132V172zm62 50v52h76c19 0 32-10 32-26s-13-26-32-26h-76zm0 100v62h84c22 0 36-11 36-31s-14-31-36-31h-84z" fill="#ffffff"/>
  <circle cx="388" cy="144" r="24" fill="#6ee7a8"/>
</svg>`;

export function createSampleSvgFile(): File {
  return new File([SAMPLE_SVG], "BozkırEdu_Logo_Vektör.svg", {
    type: "image/svg+xml",
  });
}

export async function createSamplePngFiles(): Promise<File[]> {
  const specs = [
    { name: "Öğrenci_Atölye_Afişi.png", bg: "#111821", fg: "#f1f5fb", accent: "#6ee7a8", label: "BOZKIREDU 01" },
    { name: "Ders_Notu_Şeması.png", bg: "#f7f4ec", fg: "#171411", accent: "#0d7a43", label: "ATÖLYE 02" },
    { name: "Yıllık_Rapor_Kapağı.png", bg: "#14100c", fg: "#faf0e1", accent: "#f0b865", label: "RAPOR 03" },
  ];

  const files: File[] = [];
  for (const spec of specs) {
    const canvas = document.createElement("canvas");
    canvas.width = 1920;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    ctx.fillStyle = spec.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Editorial dot grid
    ctx.fillStyle = spec.fg;
    ctx.globalAlpha = 0.08;
    for (let x = 40; x < canvas.width; x += 40) {
      for (let y = 40; y < canvas.height; y += 40) {
        ctx.fillRect(x, y, 3, 3);
      }
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = spec.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(72, 72, canvas.width - 144, canvas.height - 144);

    ctx.fillStyle = spec.fg;
    ctx.font = "800 104px sans-serif";
    ctx.fillText(spec.label, 140, 480);

    ctx.fillStyle = spec.accent;
    ctx.font = "600 44px monospace";
    ctx.fillText("1920x1080 · Yerel Örnek Görsel · BozkırEdu Dönüştür", 140, 580);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Örnek PNG üretilemedi."))),
        "image/png"
      );
    });
    files.push(new File([blob], spec.name, { type: "image/png" }));
  }

  return files;
}

export const SAMPLE_CSV_SEMICOLON = `Öğrenci No;Ad Soyad;Sınıf;Bölüm;Not Ortalaması;Aktif
1042;Ayşe Yılmaz;10-A;Bilişim Teknolojileri;92.5;true
1088;Mehmet Demir;11-B;Web Programcılığı;86.0;true
1123;Zeynep Kaya;9-A;Programlama Temelleri;95.2;true
1157;Kerem Öztürk;12-A;Ağ Sistemleri;78.4;false
1194;Elif Şahin;11-A;Veri Tabanı;91.0;true`;

export const SAMPLE_JSON_DATA = JSON.stringify(
  [
    { kod: "BLG-101", ders: "Bilişim Teknolojileri Temelleri", sinif: 9, saat: 4, aktif: true },
    { kod: "PRG-102", ders: "Programlama Temelleri", sinif: 9, saat: 6, aktif: true },
    { kod: "WEB-204", ders: "Web Tabanlı Uygulama Geliştirme", sinif: 10, saat: 6, aktif: true },
    { kod: "VTB-301", ders: "Veri Tabanı ve SQL", sinif: 11, saat: 5, aktif: true },
    { kod: "SBG-308", ders: "Siber Güvenlik Temelleri", sinif: 11, saat: 4, aktif: false },
  ],
  null,
  2
);

export const SAMPLE_MARKDOWN_DOC = `# BozkırEdu Dönüştür — Örnek Atölye Raporu

Bu belge tamamen **tarayıcı içinde** dönüştürüldü ve hiçbir sunucuya yüklenmedi.

## Temel İlkeler

- Dosyalar yalnızca yerel bellekte (RAM) işlenir.
- Sihirli bayt başlığı ile gerçek format anında doğrulanır.
- \`SHA-256\` özeti ile çıktı bütünlüğü kontrol edilir.

> Açık kaynak, ücretsiz ve çevrimdışı çalışabilen araçlar herkesin hakkıdır.

## Komut Örneği

\`\`\`bash
npm run typecheck && npm test && npm run build
\`\`\`
`;

export function createSampleAudioFile(): File {
  const wav = createSampleChordWav(44100, 2.4);
  const copy = new Uint8Array(wav.byteLength);
  copy.set(wav);
  return new File([copy], "BozkırEdu_Akor_Örnek.wav", { type: "audio/wav" });
}

export async function createSampleZipFile(): Promise<File> {
  const enc = new TextEncoder();
  const zipBytes = await createZip(
    [
      { name: "okubeni.md", data: enc.encode(SAMPLE_MARKDOWN_DOC) },
      { name: "veriler/ogrenciler.csv", data: enc.encode(SAMPLE_CSV_SEMICOLON) },
      { name: "veriler/dersler.json", data: enc.encode(SAMPLE_JSON_DATA) },
      { name: "marka/logo.svg", data: enc.encode(SAMPLE_SVG) },
    ],
    { compress: true }
  );
  const copy = new Uint8Array(zipBytes.byteLength);
  copy.set(zipBytes);
  return new File([copy], "bozkiredu-ornek-arsiv.zip", {
    type: "application/zip",
  });
}

export function createSampleCsvFile(): File {
  return new File([SAMPLE_CSV_SEMICOLON], "Öğrenci_Listesi_2026.csv", {
    type: "text/csv;charset=utf-8",
  });
}
