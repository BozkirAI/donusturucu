import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  base64ToText,
  buildHexDump,
  computeHashHex,
  decodeHtmlEntities,
  encodeHtmlEntities,
  hexToRgb,
  oklchToRgb,
  rgbToAllColors,
  textToBase64,
  toDataUri,
  verifyChecksum,
  type HashAlgorithm,
} from "../engines/devEngine";
import { createSampleSvgFile } from "../engines/samples";
import { formatBytes, handleCardSpotlight } from "../lib/format";
import { CopyButton } from "../components/ActionButtons";
import { IconCheck, IconSpark, IconUpload, IconX } from "../components/Icons";

interface DevStudioProps {
  incomingFiles?: File[];
}

type DevTool = "hash" | "base64" | "escape" | "hex" | "time" | "color";

export default function DevStudio({ incomingFiles }: DevStudioProps) {
  const [tool, setTool] = useState<DevTool>("hash");

  // Hash & Checksum
  const [hashAlgo, setHashAlgo] = useState<HashAlgorithm>("SHA-256");
  const [hashText, setHashText] = useState("BozkırEdu Dönüştür — Sıfır Sunucu Yerel Bütünlük Testi");
  const [hashFile, setHashFile] = useState<{ name: string; bytes: Uint8Array; mime: string } | null>(null);
  const [hashResult, setHashResult] = useState("");
  const [expectedHash, setExpectedHash] = useState("");

  // Base64 / Data-URI
  const [b64Mode, setB64Mode] = useState<"encode" | "decode">("encode");
  const [b64Input, setB64Input] = useState("Merhaba BozkırEdu! Türkçe UTF-8: ğüşiöç");
  const [b64FileUri, setB64FileUri] = useState("");

  // URL & HTML Escape
  const [escMode, setEscMode] = useState<"urlEnc" | "urlDec" | "htmlEnc" | "htmlDec">("urlEnc");
  const [escInput, setEscInput] = useState("https://donusturucu.bozkiredu.org/?sorgu=Bilişim & Kodlama <2026>");

  // Hex Viewer
  const [hexBytes, setHexBytes] = useState<Uint8Array>(() =>
    new TextEncoder().encode("%PDF-1.4\n%BozkırEdu Hex İnceleyici Örneği\n0123456789ABCDEF")
  );
  const [hexLabel, setHexLabel] = useState("Örnek Bayt Dizisi");
  const [hexOffset, setHexOffset] = useState(0);

  // Unix Timestamp
  const [unixInput, setUnixInput] = useState(() => String(Math.floor(Date.now() / 1000)));

  // Color Space
  const [hexColor, setHexColor] = useState("#0D7A43");
  const [okL, setOkL] = useState(52);
  const [okC, setOkC] = useState(0.13);
  const [okH, setOkH] = useState(155);

  const fileRef = useRef<HTMLInputElement>(null);

  const loadBinaryFile = async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    setHashFile({ name: file.name, bytes, mime: file.type || "application/octet-stream" });
    setHexBytes(bytes);
    setHexLabel(`${file.name} (${formatBytes(bytes.length)})`);
    setHexOffset(0);
    setB64FileUri(toDataUri(bytes, file.type || "application/octet-stream"));
  };

  useEffect(() => {
    if (incomingFiles && incomingFiles.length > 0) {
      void loadBinaryFile(incomingFiles[0]);
    }
  }, [incomingFiles]);

  useEffect(() => {
    let active = true;
    const payload = hashFile ? hashFile.bytes : hashText;
    void computeHashHex(payload, hashAlgo).then((hex) => {
      if (active) setHashResult(hex);
    });
    return () => {
      active = false;
    };
  }, [hashText, hashFile, hashAlgo]);

  const checksumMatch = useMemo(() => {
    if (!expectedHash.trim()) return null;
    return verifyChecksum(hashResult, expectedHash);
  }, [hashResult, expectedHash]);

  const b64Output = useMemo(() => {
    try {
      return b64Mode === "encode" ? textToBase64(b64Input) : base64ToText(b64Input);
    } catch {
      return "Geçersiz Base64 girdisi.";
    }
  }, [b64Mode, b64Input]);

  const escOutput = useMemo(() => {
    try {
      if (escMode === "urlEnc") return encodeURIComponent(escInput);
      if (escMode === "urlDec") return decodeURIComponent(escInput);
      if (escMode === "htmlEnc") return encodeHtmlEntities(escInput);
      return decodeHtmlEntities(escInput);
    } catch {
      return "Geçersiz kodlama girdisi.";
    }
  }, [escMode, escInput]);

  const hexRows = useMemo(
    () => buildHexDump(hexBytes, hexOffset, 256),
    [hexBytes, hexOffset]
  );

  const parsedTime = useMemo(() => {
    const raw = unixInput.trim();
    if (!raw) return null;
    const num = Number(raw);
    const ms = Number.isFinite(num)
      ? Math.abs(num) < 1e12
        ? num * 1000
        : num
      : Date.parse(raw);
    if (!Number.isFinite(ms)) return null;
    const d = new Date(ms);
    return {
      seconds: Math.floor(ms / 1000),
      millis: Math.floor(ms),
      iso: d.toISOString(),
      localTr: d.toLocaleString("tr-TR", {
        dateStyle: "full",
        timeStyle: "medium",
      }),
    };
  }, [unixInput]);

  const colorInfo = useMemo(() => {
    const rgb = hexToRgb(hexColor) ?? [13, 122, 67];
    return rgbToAllColors(rgb[0], rgb[1], rgb[2]);
  }, [hexColor]);

  const applyOklch = (nextL: number, nextC: number, nextH: number) => {
    setOkL(nextL);
    setOkC(nextC);
    setOkH(nextH);
    const [r, g, b] = oklchToRgb(nextL, nextC, nextH);
    setHexColor(rgbToAllColors(r, g, b).hex);
  };

  return (
    <div className="panel-enter space-y-5">
      <div className="surface-card spotlight-card p-5" onMouseMove={handleCardSpotlight}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold" style={{ color: "var(--ink-primary)" }}>
              Geliştirici ve Bütünlük Stüdyosu
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
              SHA-256/384/512 Checksum Doğrulayıcı · Base64 Data-URI · URL/HTML Kaçış · Hex İnceleyici · Unix Zaman · OKLCH Renk
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadBinaryFile(createSampleSvgFile())}
              className="pressable btn-subtle inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <IconSpark size={14} />
              <span>Örnek Dosya Yükle</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              className="sr-only"
              aria-label="İnceleme veya hash için dosya seç"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                if (f) void loadBinaryFile(f);
                e.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="pressable btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <IconUpload size={14} />
              <span>Dosya Yükle</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Geliştirici alt araçları">
          {(
            [
              ["hash", "SHA Özet & Checksum"],
              ["base64", "Base64 / Data-URI"],
              ["escape", "URL & HTML Kaçış"],
              ["hex", "Hex İnceleyici"],
              ["time", "Unix Zaman Damgası"],
              ["color", "HEX / RGB / HSL / OKLCH"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tool === id}
              type="button"
              onClick={() => setTool(id)}
              className={`pressable px-3 py-1.5 text-xs ${tool === id ? "btn-ink" : "btn-subtle"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tool 1: Hash & Checksum */}
      {tool === "hash" && (
        <div className="surface-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(["SHA-256", "SHA-384", "SHA-512"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={hashAlgo === a}
                  onClick={() => setHashAlgo(a)}
                  className={`pressable px-3 py-1.5 font-mono-code text-xs ${
                    hashAlgo === a ? "btn-ink" : "btn-subtle"
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
            {hashFile && (
              <div className="flex items-center gap-2 text-xs font-mono-code">
                <span>Dosya modu: <strong>{hashFile.name}</strong></span>
                <button
                  type="button"
                  onClick={() => setHashFile(null)}
                  className="pressable btn-subtle px-2 py-0.5 text-[11px]"
                >
                  Metne Dön
                </button>
              </div>
            )}
          </div>

          {!hashFile && (
            <div>
              <label htmlFor="hash-input" className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
                Özetlenecek Metin
              </label>
              <textarea
                id="hash-input"
                rows={4}
                value={hashText}
                onInput={(e) => setHashText(e.currentTarget.value)}
                className="field-input font-mono-code text-xs"
              />
            </div>
          )}

          <div
            className="rounded-xl border p-3.5"
            style={{
              borderColor: "var(--border-hairline)",
              backgroundColor: "var(--surface-subtle)",
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-bold font-mono-code" style={{ color: "var(--ink-secondary)" }}>
                Hesaplanan {hashAlgo}
              </span>
              <CopyButton text={hashResult} />
            </div>
            <code className="block break-all text-xs font-semibold" style={{ color: "var(--ink-primary)" }}>
              {hashResult}
            </code>
          </div>

          <div>
            <label htmlFor="checksum-verify" className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
              Checksum Doğrulayıcı (Beklenen özeti yapıştırın)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                id="checksum-verify"
                type="text"
                value={expectedHash}
                onInput={(e) => setExpectedHash(e.currentTarget.value)}
                placeholder="Karşılaştırmak istediğiniz SHA özetini buraya yapıştırın..."
                className="field-input font-mono-code text-xs flex-1"
              />
              {checksumMatch !== null && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold shrink-0"
                  style={{
                    backgroundColor: checksumMatch
                      ? "var(--accent-ok-bg)"
                      : "var(--accent-err-bg)",
                    color: checksumMatch ? "var(--accent-ok)" : "var(--accent-err)",
                  }}
                >
                  {checksumMatch ? <IconCheck size={14} /> : <IconX size={14} />}
                  <span>{checksumMatch ? "Bütünlük Eşleşti" : "Uyuşmuyor"}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tool 2: Base64 & Data-URI */}
      {tool === "base64" && (
        <div className="surface-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={b64Mode === "encode"}
              onClick={() => setB64Mode("encode")}
              className={`pressable px-3 py-1.5 text-xs ${b64Mode === "encode" ? "btn-ink" : "btn-subtle"}`}
            >
              Metin → Base64
            </button>
            <button
              type="button"
              aria-pressed={b64Mode === "decode"}
              onClick={() => setB64Mode("decode")}
              className={`pressable px-3 py-1.5 text-xs ${b64Mode === "decode" ? "btn-ink" : "btn-subtle"}`}
            >
              Base64 → Metin
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="b64-in" className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
                Girdi
              </label>
              <textarea
                id="b64-in"
                rows={7}
                value={b64Input}
                onInput={(e) => setB64Input(e.currentTarget.value)}
                className="field-input font-mono-code text-xs"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="b64-out" className="text-xs font-semibold" style={{ color: "var(--ink-secondary)" }}>
                  Çıktı
                </label>
                <CopyButton text={b64Output} />
              </div>
              <textarea
                id="b64-out"
                rows={7}
                readOnly
                value={b64Output}
                className="field-input font-mono-code text-xs"
              />
            </div>
          </div>
          {b64FileUri && (
            <div className="border-t pt-4" style={{ borderColor: "var(--border-hairline)" }}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold" style={{ color: "var(--ink-secondary)" }}>
                  Yüklenen Dosya Data-URI ({formatBytes(b64FileUri.length)})
                </span>
                <CopyButton text={b64FileUri} label="Data-URI Kopyala" />
              </div>
              <textarea
                aria-label="Dosya Data-URI çıktısı"
                rows={3}
                readOnly
                value={b64FileUri}
                className="field-input font-mono-code text-[11px]"
              />
            </div>
          )}
        </div>
      )}

      {/* Tool 3: URL & HTML Escape */}
      {tool === "escape" && (
        <div className="surface-card p-5 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["urlEnc", "URL Kodla"],
                ["urlDec", "URL Çöz"],
                ["htmlEnc", "HTML Kaçış Kodla"],
                ["htmlDec", "HTML Kaçış Çöz"],
              ] as const
            ).map(([m, l]) => (
              <button
                key={m}
                type="button"
                aria-pressed={escMode === m}
                onClick={() => setEscMode(m)}
                className={`pressable px-3 py-1.5 text-xs ${escMode === m ? "btn-ink" : "btn-subtle"}`}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <textarea
              aria-label="Kaçış kodlama girdisi"
              rows={6}
              value={escInput}
              onInput={(e) => setEscInput(e.currentTarget.value)}
              className="field-input font-mono-code text-xs"
            />
            <div className="space-y-2">
              <div className="flex justify-end">
                <CopyButton text={escOutput} />
              </div>
              <textarea
                aria-label="Kaçış kodlama çıktısı"
                rows={6}
                readOnly
                value={escOutput}
                className="field-input font-mono-code text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tool 4: Hex Viewer */}
      {tool === "hex" && (
        <div className="surface-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold font-mono-code" style={{ color: "var(--ink-primary)" }}>
              {hexLabel} · Offset 0x{hexOffset.toString(16).toUpperCase().padStart(6, "0")}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={hexOffset === 0}
                onClick={() => setHexOffset((o) => Math.max(0, o - 256))}
                className="pressable btn-subtle px-2.5 py-1 text-xs"
              >
                Önceki 256 B
              </button>
              <button
                type="button"
                disabled={hexOffset + 256 >= hexBytes.length}
                onClick={() => setHexOffset((o) => o + 256)}
                className="pressable btn-subtle px-2.5 py-1 text-xs"
              >
                Sonraki 256 B
              </button>
            </div>
          </div>
          <div
            className="overflow-x-auto rounded-xl border p-3 font-mono-code text-[11px] leading-6"
            style={{
              borderColor: "var(--border-hairline)",
              backgroundColor: "var(--surface-subtle)",
            }}
          >
            {hexRows.map((row, rIdx) => (
              <div key={row.offset} className="flex gap-4 whitespace-pre">
                <span style={{ color: "var(--ink-muted)" }}>{row.offset}</span>
                <span>
                  {row.hex.map((h, i) => (
                    <span
                      key={i}
                      className={i === 7 ? "mr-3" : "mr-1.5"}
                      style={{
                        color:
                          hexOffset === 0 && rIdx === 0 && i < 8
                            ? "var(--accent-ok)"
                            : "var(--ink-primary)",
                        fontWeight: hexOffset === 0 && rIdx === 0 && i < 8 ? 700 : 400,
                      }}
                    >
                      {h}
                    </span>
                  ))}
                </span>
                <span style={{ color: "var(--ink-secondary)" }}>|{row.ascii}|</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tool 5: Unix Timestamp */}
      {tool === "time" && (
        <div className="surface-card p-5 space-y-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[220px]">
              <label htmlFor="unix-in" className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
                Unix Saniye, Milisaniye veya ISO Tarih
              </label>
              <input
                id="unix-in"
                type="text"
                value={unixInput}
                onInput={(e) => setUnixInput(e.currentTarget.value)}
                className="field-input font-mono-code text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => setUnixInput(String(Math.floor(Date.now() / 1000)))}
              className="pressable btn-ink px-4 py-2 text-xs"
            >
              Şimdi
            </button>
          </div>
          {parsedTime && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                ["Unix Saniye", String(parsedTime.seconds)],
                ["Unix Milisaniye", String(parsedTime.millis)],
                ["ISO 8601 (UTC)", parsedTime.iso],
                ["Yerel Tarih (tr-TR)", parsedTime.localTr],
              ].map(([lbl, val]) => (
                <div
                  key={lbl}
                  className="flex items-center justify-between rounded-xl border p-3"
                  style={{
                    borderColor: "var(--border-hairline)",
                    backgroundColor: "var(--surface-subtle)",
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>{lbl}</div>
                    <div className="font-mono-code text-xs font-bold truncate tabular-nums">{val}</div>
                  </div>
                  <CopyButton text={val} label="Kopyala" className="btn-subtle px-2 py-1 text-[11px]" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tool 6: Color Space (HEX <-> RGB <-> HSL <-> OKLCH) */}
      {tool === "color" && (
        <div className="surface-card p-5 space-y-4">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  aria-label="Renk seçici"
                  value={colorInfo.hex}
                  onInput={(e) => {
                    const next = e.currentTarget.value.toUpperCase();
                    setHexColor(next);
                    const rgb = hexToRgb(next);
                    if (rgb) {
                      const info = rgbToAllColors(rgb[0], rgb[1], rgb[2]);
                      setOkL(info.okL);
                      setOkC(info.okC);
                      setOkH(info.okH);
                    }
                  }}
                  className="h-14 w-16 rounded-xl border cursor-pointer"
                  style={{ borderColor: "var(--border-strong)" }}
                />
                <div className="flex-1">
                  <label htmlFor="color-hex" className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                    HEX Kodu
                  </label>
                  <input
                    id="color-hex"
                    type="text"
                    value={hexColor}
                    onInput={(e) => setHexColor(e.currentTarget.value)}
                    className="field-input font-mono-code text-xs uppercase"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <label className="flex justify-between text-xs font-mono-code">
                  <span>OKLCH Açıklık (L)</span>
                  <span className="tabular-nums">{okL.toFixed(1)}%</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={okL}
                  onInput={(e) => applyOklch(Number(e.currentTarget.value), okC, okH)}
                  className="w-full accent-current"
                />

                <label className="flex justify-between text-xs font-mono-code">
                  <span>OKLCH Kroma (C)</span>
                  <span className="tabular-nums">{okC.toFixed(3)}</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={0.32}
                  step={0.005}
                  value={okC}
                  onInput={(e) => applyOklch(okL, Number(e.currentTarget.value), okH)}
                  className="w-full accent-current"
                />

                <label className="flex justify-between text-xs font-mono-code">
                  <span>OKLCH Ton (H)</span>
                  <span className="tabular-nums">{okH.toFixed(0)}°</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={1}
                  value={okH}
                  onInput={(e) => applyOklch(okL, okC, Number(e.currentTarget.value))}
                  className="w-full accent-current"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div
                className="rounded-xl border p-4 flex items-center justify-between"
                style={{
                  backgroundColor: colorInfo.hex,
                  borderColor: "var(--border-hairline)",
                }}
              >
                <span className="rounded px-2 py-1 text-xs font-bold" style={{ color: "#ffffff", backgroundColor: "rgba(0,0,0,0.35)" }}>
                  Beyaz Kontrast: {colorInfo.contrastWhite}:1
                </span>
                <span className="rounded px-2 py-1 text-xs font-bold" style={{ color: "#000000", backgroundColor: "rgba(255,255,255,0.55)" }}>
                  Siyah Kontrast: {colorInfo.contrastBlack}:1
                </span>
              </div>

              {[
                ["HEX", colorInfo.hex],
                ["RGB", `rgb(${colorInfo.r}, ${colorInfo.g}, ${colorInfo.b})`],
                ["HSL", `hsl(${colorInfo.h}deg ${colorInfo.s}% ${colorInfo.l}%)`],
                ["OKLCH", `oklch(${colorInfo.okL}% ${colorInfo.okC} ${colorInfo.okH})`],
              ].map(([name, val]) => (
                <div
                  key={name}
                  className="flex items-center justify-between rounded-lg border px-3 py-2"
                  style={{
                    borderColor: "var(--border-hairline)",
                    backgroundColor: "var(--surface-subtle)",
                  }}
                >
                  <div>
                    <span className="text-[10px] font-bold mr-2" style={{ color: "var(--ink-muted)" }}>{name}</span>
                    <code className="text-xs font-semibold tabular-nums">{val}</code>
                  </div>
                  <CopyButton text={val} className="btn-subtle px-2 py-1 text-[11px]" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
