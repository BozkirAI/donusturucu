import { useEffect, useRef, useState } from "preact/hooks";
import {
  THEME_PRESETS,
  type ResolvedTheme,
  type ThemePresetId,
} from "../lib/theme";
import {
  IconBolt,
  IconMoon,
  IconPalette,
  IconShield,
  IconSun,
} from "./Icons";

interface TopBarProps {
  preset: ThemePresetId;
  resolvedTheme: ResolvedTheme;
  lowRam: boolean;
  onSelectPreset: (id: ThemePresetId, origin?: { x: number; y: number }) => void;
  onToggleTheme: (origin?: { x: number; y: number }) => void;
  onToggleLowRam: () => void;
  onScrollHome: () => void;
}

export function TopBar({
  preset,
  resolvedTheme,
  lowRam,
  onSelectPreset,
  onToggleTheme,
  onToggleLowRam,
  onScrollHome,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <header
      className="glass-header sticky top-0 z-40 border-b"
      style={{ borderColor: "var(--border-hairline)" }}
    >
      <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={onScrollHome}
          className="pressable flex items-center gap-2.5 sm:gap-3 bg-transparent border-0 p-0 text-left cursor-pointer"
          aria-label="BozkırEdu KonPLR başa dön"
        >
          <img
            src={
              resolvedTheme === "dark"
                ? "/brand/bozkiredu-white.png"
                : "/brand/bozkiredu-black.png"
            }
            alt="BozkırEdu"
            width={108}
            height={26}
            className="h-5 sm:h-6 w-auto object-contain select-none"
          />
          <span
            aria-hidden="true"
            className="h-5 w-px shrink-0"
            style={{ backgroundColor: "var(--border-hairline)" }}
          />
          <img
            src={
              resolvedTheme === "dark"
                ? "/brand/konplr-white.png"
                : "/brand/konplr-black.png"
            }
            alt="KonPLR"
            width={92}
            height={22}
            className="h-4 sm:h-5 w-auto object-contain select-none"
          />
        </button>

        <div className="flex items-center gap-2">
          <span
            className="hidden md:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
            style={{
              borderColor: "var(--border-hairline)",
              backgroundColor: "var(--surface-subtle)",
              color: "var(--ink-secondary)",
            }}
          >
            <IconShield size={13} />
            <span>%100 Tarayıcı İçi · 0 Yükleme</span>
          </span>

          <button
            type="button"
            onClick={onToggleLowRam}
            aria-pressed={lowRam}
            className={`pressable inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs ${
              lowRam ? "btn-ink" : "btn-subtle"
            }`}
            title="Animasyonsuz / Düşük RAM modunu aç veya kapat"
          >
            <IconBolt size={14} />
            <span className="hidden sm:inline">
              {lowRam ? "Düşük RAM Açık" : "Düşük RAM"}
            </span>
          </button>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Tema paleti seç"
              className="pressable btn-subtle inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs"
            >
              <IconPalette size={15} />
              <span className="hidden lg:inline">Tema</span>
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Tema seçenekleri"
                className="panel-frame absolute right-0 mt-2 w-56 p-1.5 z-50"
              >
                {THEME_PRESETS.map((p) => {
                  const active = p.id === preset;
                  return (
                    <button
                      key={p.id}
                      role="menuitemradio"
                      aria-checked={active}
                      type="button"
                      onClick={(e) => {
                        onSelectPreset(p.id, { x: e.clientX, y: e.clientY });
                        setMenuOpen(false);
                      }}
                      className="pressable flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium cursor-pointer border-0"
                      style={{
                        backgroundColor: active
                          ? "var(--surface-elevated)"
                          : "transparent",
                        color: "var(--ink-primary)",
                      }}
                    >
                      <span>{p.name}</span>
                      <span className="flex items-center gap-1" aria-hidden="true">
                        {p.swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="h-3 w-3 rounded-full border"
                            style={{
                              backgroundColor: hex,
                              borderColor: "var(--border-hairline)",
                            }}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => onToggleTheme({ x: e.clientX, y: e.clientY })}
            aria-label={
              resolvedTheme === "dark"
                ? "Aydınlık temaya geç"
                : "Koyu temaya geç"
            }
            className="pressable btn-outline inline-flex h-8 w-8 items-center justify-center p-0"
          >
            {resolvedTheme === "dark" ? (
              <IconSun size={16} />
            ) : (
              <IconMoon size={16} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
