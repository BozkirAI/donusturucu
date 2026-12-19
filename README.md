<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./public/brand/lockup-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./public/brand/lockup-light.png" />
    <img alt="BozkırEdu | KonPLR" src="./public/brand/lockup-light.png" width="460" />
  </picture>
</p>

<h3 align="center">KonPLR — BozkırEdu çevrimdışı yerel dosya ve format dönüştürme iş istasyonu</h3>

<p align="center">
  <strong>Canlı Adres:</strong> <a href="https://donusturucu.bozkiredu.org">https://donusturucu.bozkiredu.org</a> ·
  <strong>Depo:</strong> <a href="https://github.com/BozkirAI/donusturucu">BozkirAI/donusturucu</a> ·
  <strong>Geliştirici:</strong> Deniz Çınar Güven (BozkırAI / BozkırEdu) ·
  <strong>Lisans:</strong> MIT
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Taray%C4%B1c%C4%B1_%C4%B0%C3%A7i-%25100_Yerel-000000?style=flat-square" alt="%100 Yerel" />
  <img src="https://img.shields.io/badge/D%C4%B1%C5%9F_A%C4%9F_%C4%B0ste%C4%9Fi-0-000000?style=flat-square" alt="0 Dış Ağ İsteği" />
  <img src="https://img.shields.io/badge/PWA-%C3%87evrimd%C4%B1%C5%9F%C4%B1-000000?style=flat-square" alt="Çevrimdışı PWA" />
  <img src="https://img.shields.io/badge/Lisans-MIT-000000?style=flat-square" alt="MIT Lisansı" />
</p>

<p align="center">
  <img src="./docs/assets/demo.gif" alt="KonPLR canlı kullanım önizlemesi" width="840" />
</p>

> Dosyalarını herhangi bir sunucuya yüklemeden, günlük kota veya reklam olmadan tarayıcı içinde dönüştürmek isteyen öğrenciler, öğretmenler ve geliştiriciler için hazırlanan çevrimdışı PWA dosya iş istasyonu.

KonPLR, [mtal.bozkiredu.org](https://mtal.bozkiredu.org) ile aynı editoryal tasarım dilini, koyu-açık tema geçişini ve yüksek okunabilirliği paylaşır. Uygulama açıldıktan sonra internet bağlantısı kesilse bile tüm dönüşüm motorları yerel bellekte (RAM) çalışmaya devam eder.

## Neler yapar?

### Evrensel sürükle-bırak ve sihirli bayt algılama
Ekranın herhangi bir yerine 1 ile 100 arasında dosya bırakıldığında yalnızca dosya uzantısına bakılmaz; ilk baytlar (magic bytes) okunarak gerçek format (`PNG`, `JPG`, `WEBP`, `BMP`, `SVG`, `WAV`, `MP3`, `ZIP`, `PDF`, `JSON`, `CSV`, `YAML`, `XML`, `SQL`) algılanır. Uygun hedef formatlar tek tıkla listelenir ve işlem sonunda eski boyut, yeni boyut ve kazanç yüzdesi gösterilerek tekli ya da tek ZIP paketi olarak indirilir.

### 5 yerel dönüşüm motoru

| Motor | Kapsam |
| :--- | :--- |
| **Görsel ve İkon Motoru** | PNG, JPG, WebP, BMP ve SVG arasında toplu dönüşüm, genişlik/yükseklik ölçekleme, kalite ayarı, şeffaflık koruma veya arka plan dolgu rengi, EXIF temizleme, SVG vektörünü 16px–4096px arasında PNG üretme ve tek görselden `favicon.ico` + 16/32/180/192/512 PNG + `manifest.webmanifest` içeren PWA İkon Paketi. |
| **Veri ve Tablo Motoru** | JSON, CSV, TSV, YAML, XML, SQL `INSERT`, Markdown Tablosu ve HTML Tablosu arasında anlık çift yönlü dönüşüm, `,` / `;` / `TAB` ayırıcı otomatik algılama, sütun seçme, satır filtreleme ve Pretty Print / Minify. |
| **Ses ve Dalga Motoru** | Web Audio API ile tarayıcıda ses açma, dalga formu önizleme, örnekleme hızı (`22.05 / 44.1 / 48 kHz`), Stereo ↔ Mono dönüşümü, tepe normalizasyonu, baş/son kırpma ve 16-bit / 24-bit PCM WAV dışa aktarımı. |
| **Doküman ve Arşiv Motoru** | Markdown ↔ temiz stilize HTML ↔ düz metin dönüşümü, çoklu görsel veya metni A4 PDF belgesine paketleme, saf yerel ZIP arşivi oluşturma ve mevcut ZIP arşivinin içindekileri CRC-32 doğrulamasıyla seçerek açma. |
| **Geliştirici ve Bütünlük Stüdyosu** | Dosya veya metin için `SHA-256` / `SHA-384` / `SHA-512` özeti ve checksum doğrulayıcı, Base64 / Data-URI, URL ve HTML kaçış kodlama, 16 baytlık Hex İnceleyici, Unix zaman damgası ve `HEX ↔ RGB ↔ HSL ↔ OKLCH` renk uzayı çevirici. |

### Zincirleme Dönüşüm Boru Hattı (Batch Pipeline Recipes)
Tek adımlı dönüşümler yerine çok adımlı iş akışları kurabilir ve tarayıcıya kaydedebilirsin. Uygulama 5 hazır tarifle gelir:

1. **Web Yayın Paketi:** Maks 1600px genişlik → EXIF temizle → %82 WebP → Türkçe küçük harf tireli slug → Tek ZIP indir.
2. **Sunum ve Sosyal Medya:** Maks 1920px genişlik → Beyaz mat dolgu → %88 JPG → EXIF temizle → Slugla → ZIP indir.
3. **PWA & Favicon Hattı:** Kare merkez kırpma → 16/32/48 binary `favicon.ico` + 180/192/512 PNG + `manifest.webmanifest` → ZIP indir.
4. **Veri Temizleme & SQL Göçü:** Ayırıcı algıla → Boş satırları temizle → Sütun adlarını slugla → SQL INSERT + JSON üret → ZIP indir.
5. **E-Tablo Rapor Paketi:** Tablo verisini oku → Temizle → Markdown Tablosu + HTML Raporu → ZIP indir.

Her sekmede yerleşik örnek dosya yükleyici bulunur; bilgisayarında dosya aramadan tüm motorları tek tıkla test edebilirsin.

## Performans, gizlilik ve güvenlik

- **Dış ağ isteği sıfır:** Yazı tipleri (`Plus Jakarta Sans` ve `JetBrains Mono`) pakete gömülüdür. Cloudflare Pages `_headers` dosyasında `connect-src 'self' data: blob:` ve `script-src 'self'` politikası uygulanır.
- **55 kB altı başlangıç paketi:** Ağır motorlar ve stüdyo panelleri yalnızca ilgili sekme açıldığında dinamik (`lazy`) olarak yüklenir. `npm run check:budget` başlangıç JS gzip boyutunu her derlemede doğrular.
- **Erişilebilirlik ve düşük RAM modu:** Tüm hareketler yalnızca GPU kompozitör özelliklerinde (`transform`, `opacity`, `clip-path`) çalışır; `prefers-reduced-motion` ve üst çubuktaki tek tıkla **Düşük RAM / Animasyonsuz** modu desteklenir.

## Kurulum ve doğrulama

```bash
# Bağımlılıkları kur
npm install

# Geliştirme sunucusunu başlat
npm run dev

# TypeScript tip kontrolü
npm run typecheck

# Vitest birim testleri
npm test

# Üretim derlemesi
npm run build

# Başlangıç JS < 55 kB gzip bütçe kontrolü
npm run check:budget
```

## Proje yapısı

```text
├── docs/assets/          # 960x540 README demo GIF
├── public/
│   ├── _headers          # Cloudflare Pages sıkı CSP ve önbellek başlıkları
│   ├── boot.js           # Sıfır flaşlı tema ve düşük RAM önyükleyici
│   ├── brand/            # Favicon, PWA ikonları ve OpenGraph kapağı
│   ├── manifest.webmanifest
│   ├── robots.txt
│   ├── sitemap.xml
│   └── sw.js             # Çevrimdışı PWA Service Worker
├── scripts/
│   └── check-budget.mjs  # Başlangıç JS < 55 kB gzip doğrulayıcı
├── src/
│   ├── components/       # TopBar, UniversalDropZone, SavingsBar, ActionButtons, Icons
│   ├── engines/          # Sihirli bayt, ZIP, ICO, BMP, EXIF, Görsel, Veri, WAV, Ses, Doküman, PDF, Dev, Boru Hattı
│   ├── lib/              # Tema (View Transitions), biçimlendirme, PWA kayıt
│   ├── studios/          # Lazy yüklenen 5 ana stüdyo + Boru Hattı stüdyosu
│   └── styles/           # BozkırEdu tasarım tokenları ve 60 FPS hareket sistemi
└── tests/                # Vitest dönüşüm, ikili başlık, slug, hash ve ZIP testleri
```

## Lisans

Bu proje [MIT Lisansı](./LICENSE) ile lisanslanmıştır. Telif hakkı © 2026 Deniz Çınar Güven (BozkırAI / BozkırEdu).
