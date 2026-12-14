const TURKISH_MAP: Record<string, string> = {
  Ç: "c",
  ç: "c",
  Ğ: "g",
  ğ: "g",
  İ: "i",
  I: "i",
  ı: "i",
  Ö: "o",
  ö: "o",
  Ş: "s",
  ş: "s",
  Ü: "u",
  ü: "u",
};

export function slugifyTurkish(input: string): string {
  const replaced = input.replace(/[ÇçĞğİIıÖöŞşÜü]/g, (ch) => TURKISH_MAP[ch] ?? ch);
  return replaced
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-") || "dosya";
}

export function slugifyFilename(filename: string, nextExtension?: string): string {
  const clean = filename.trim().replace(/^.*[\\/]/, "");
  const dotIdx = clean.lastIndexOf(".");
  const hasExt = dotIdx > 0 && dotIdx < clean.length - 1;
  const stem = hasExt ? clean.slice(0, dotIdx) : clean;
  const currentExt = hasExt ? clean.slice(dotIdx + 1).toLowerCase() : "";
  const finalExt = (nextExtension ?? currentExt).replace(/^\./, "").toLowerCase();
  const slugStem = slugifyTurkish(stem);
  return finalExt ? `${slugStem}.${finalExt}` : slugStem;
}
