export type ThemePresetId =
  | "bw-light"
  | "bw-dark"
  | "paper"
  | "midnight"
  | "terminal"
  | "amber";

export type ResolvedTheme = "light" | "dark";

export interface ThemeMeta {
  id: ThemePresetId;
  name: string;
  mode: ResolvedTheme;
  themeColor: string;
  swatches: [string, string, string];
}

export const THEME_PRESETS: ThemeMeta[] = [
  {
    id: "bw-light",
    name: "Beyaz / Siyah",
    mode: "light",
    themeColor: "#ffffff",
    swatches: ["#ffffff", "#f5f5f5", "#000000"],
  },
  {
    id: "bw-dark",
    name: "Siyah / Beyaz",
    mode: "dark",
    themeColor: "#000000",
    swatches: ["#000000", "#141414", "#ffffff"],
  },
  {
    id: "paper",
    name: "Sıcak Kâğıt",
    mode: "light",
    themeColor: "#f7f4ec",
    swatches: ["#f7f4ec", "#ede8dc", "#171411"],
  },
  {
    id: "midnight",
    name: "Gece Mürekkebi",
    mode: "dark",
    themeColor: "#0b0f17",
    swatches: ["#0b0f17", "#121926", "#e8f0fc"],
  },
  {
    id: "terminal",
    name: "Bilişim Atölyesi",
    mode: "dark",
    themeColor: "#070c09",
    swatches: ["#070c09", "#0e1712", "#6ee7a8"],
  },
  {
    id: "amber",
    name: "Gece Kehribarı",
    mode: "dark",
    themeColor: "#14100c",
    swatches: ["#14100c", "#1e1812", "#f0b865"],
  },
];

const PRESET_KEY = "bozkiredu-theme-preset";
const SCHEME_KEY = "color-scheme";
const LOWRAM_KEY = "bozkiredu-donustur-lowram";

export function getPresetMeta(id: string | null | undefined): ThemeMeta {
  const found = THEME_PRESETS.find((p) => p.id === id);
  if (found) return found;
  const osDark =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  return osDark ? THEME_PRESETS[1] : THEME_PRESETS[0];
}

export function readInitialPreset(): ThemePresetId {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.dataset.preset;
    if (THEME_PRESETS.some((p) => p.id === attr)) {
      return attr as ThemePresetId;
    }
  }
  try {
    return getPresetMeta(localStorage.getItem(PRESET_KEY)).id;
  } catch {
    return "bw-light";
  }
}

export function readLowRamMode(): boolean {
  try {
    return localStorage.getItem(LOWRAM_KEY) === "1";
  } catch {
    return false;
  }
}

export function applyLowRamMode(enabled: boolean): void {
  const root = document.documentElement;
  if (enabled) {
    root.dataset.animations = "off";
    root.dataset.effects = "off";
  } else {
    delete root.dataset.animations;
    delete root.dataset.effects;
  }
  try {
    localStorage.setItem(LOWRAM_KEY, enabled ? "1" : "0");
  } catch {
    // ignore
  }
}

function commitDomTheme(meta: ThemeMeta, suppressTransitions: boolean): void {
  const root = document.documentElement;
  if (suppressTransitions) {
    root.setAttribute("data-theme-switching", "1");
  }
  root.dataset.theme = meta.mode;
  root.dataset.preset = meta.id;

  const cs = document.querySelector('meta[name="color-scheme"]');
  if (cs) cs.setAttribute("content", meta.mode);
  const tc = document.getElementById("theme-color-meta");
  if (tc) tc.setAttribute("content", meta.themeColor);

  try {
    localStorage.setItem(PRESET_KEY, meta.id);
    localStorage.setItem(SCHEME_KEY, meta.mode);
  } catch {
    // ignore
  }

  if (suppressTransitions) {
    void root.offsetHeight;
    requestAnimationFrame(() => {
      root.removeAttribute("data-theme-switching");
    });
  }
}

export function applyThemeWithTransition(
  nextId: ThemePresetId,
  origin?: { x: number; y: number }
): ThemeMeta {
  const meta = getPresetMeta(nextId);
  const root = document.documentElement;
  const animationsOff = root.dataset.animations === "off";
  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };

  if (
    origin &&
    !animationsOff &&
    !reduced &&
    typeof doc.startViewTransition === "function"
  ) {
    const maxX = Math.max(origin.x, window.innerWidth - origin.x);
    const maxY = Math.max(origin.y, window.innerHeight - origin.y);
    const radius = Math.hypot(maxX, maxY);
    root.style.setProperty("--vt-x", `${Math.round(origin.x)}px`);
    root.style.setProperty("--vt-y", `${Math.round(origin.y)}px`);
    root.style.setProperty("--vt-r", `${Math.ceil(radius)}px`);
    doc.startViewTransition(() => {
      commitDomTheme(meta, false);
    });
  } else {
    commitDomTheme(meta, true);
  }

  return meta;
}
