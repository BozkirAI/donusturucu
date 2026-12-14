import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";

const DIST = resolve("dist");
const MAX_INITIAL_JS_GZIP_BYTES = 55 * 1024; // 55 kB hard ceiling

const indexHtml = readFileSync(resolve(DIST, "index.html"), "utf8");

// Extract initial entry scripts & modulepreload links referenced by index.html
const scriptRefs = new Set();
const scriptRegex = /<script[^>]+src=["']([^"']+\.js)["'][^>]*>/gi;
const preloadRegex = /<link[^>]+rel=["']modulepreload["'][^>]+href=["']([^"']+\.js)["'][^>]*>/gi;

let m;
while ((m = scriptRegex.exec(indexHtml)) !== null) {
  scriptRefs.add(m[1]);
}
while ((m = preloadRegex.exec(indexHtml)) !== null) {
  scriptRefs.add(m[1]);
}

if (scriptRefs.size === 0) {
  console.error("HATA: dist/index.html icinde baslangic JS dosyasi bulunamadi.");
  process.exit(1);
}

let totalRaw = 0;
let totalGzip = 0;

console.log("=== BozkirEdu Donustur — Baslangic JS Butce Raporu ===");
for (const ref of scriptRefs) {
  const relPath = ref.replace(/^\/+/, "");
  const fullPath = resolve(DIST, relPath);
  const content = readFileSync(fullPath);
  const rawBytes = statSync(fullPath).size;
  const gzipBytes = gzipSync(content, { level: 9 }).length;
  totalRaw += rawBytes;
  totalGzip += gzipBytes;
  console.log(
    `  - ${relPath.padEnd(36)} raw: ${(rawBytes / 1024).toFixed(2)} kB | gzip: ${(gzipBytes / 1024).toFixed(2)} kB`
  );
}

const totalGzipKb = totalGzip / 1024;
console.log("------------------------------------------------------");
console.log(
  `  TOPLAM BASLANGIC JS: raw ${(totalRaw / 1024).toFixed(2)} kB | gzip ${totalGzipKb.toFixed(2)} kB / 55.00 kB`
);

if (totalGzip >= MAX_INITIAL_JS_GZIP_BYTES) {
  console.error(
    `BUTCE ASILDI: Baslangic JS gzip (${totalGzipKb.toFixed(2)} kB) 55 kB sinirini asti!`
  );
  process.exit(1);
}

console.log("BUTCE GECTI: Baslangic JS gzip 55 kB altinda.");
