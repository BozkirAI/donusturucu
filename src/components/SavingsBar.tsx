import { useEffect, useState } from "preact/hooks";
import { computeSavings, formatBytes } from "../lib/format";

interface SavingsBarProps {
  oldBytes: number;
  newBytes: number;
  label?: string;
}

export function SavingsBar({
  oldBytes,
  newBytes,
  label = "Boyut Karşılaştırması",
}: SavingsBarProps) {
  const { savedBytes, percent, ratio } = computeSavings(oldBytes, newBytes);
  const [displayPct, setDisplayPct] = useState(0);
  const [displaySaved, setDisplaySaved] = useState(0);
  const [barScale, setBarScale] = useState(1);

  useEffect(() => {
    const reduced =
      document.documentElement.dataset.animations === "off" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      setDisplayPct(percent);
      setDisplaySaved(savedBytes);
      setBarScale(ratio);
      return;
    }

    setBarScale(1);
    let rafId = 0;
    const start = performance.now();
    const duration = 520;

    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayPct(percent * eased);
      setDisplaySaved(savedBytes * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(frame);
      }
    };

    const barTimer = requestAnimationFrame(() => {
      setBarScale(ratio);
    });
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(barTimer);
    };
  }, [oldBytes, newBytes, percent, savedBytes, ratio]);

  const isSmaller = savedBytes >= 0;

  return (
    <div
      className="surface-card p-3.5"
      style={{ backgroundColor: "var(--surface-subtle)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span style={{ color: "var(--ink-secondary)", fontWeight: 600 }}>
          {label}
        </span>
        <div className="flex items-center gap-2 font-mono-code tabular-nums">
          <span style={{ color: "var(--ink-muted)" }}>
            {formatBytes(oldBytes)}
          </span>
          <span aria-hidden="true" style={{ color: "var(--ink-muted)" }}>
            →
          </span>
          <strong style={{ color: "var(--ink-primary)" }}>
            {formatBytes(newBytes)}
          </strong>
          <span
            className="rounded px-1.5 py-0.5 text-[11px] font-bold"
            style={{
              backgroundColor: isSmaller
                ? "var(--accent-ok-bg)"
                : "var(--accent-warn-bg)",
              color: isSmaller ? "var(--accent-ok)" : "var(--accent-warn)",
            }}
          >
            {isSmaller
              ? `-%${Math.abs(displayPct).toFixed(1)} (${formatBytes(Math.abs(displaySaved))} kazanç)`
              : `+%${Math.abs(displayPct).toFixed(1)}`}
          </span>
        </div>
      </div>

      <div
        className="mt-2.5 h-2 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: "var(--border-hairline)" }}
        aria-hidden="true"
      >
        <div
          className="size-bar-fill h-full w-full rounded-full"
          style={{
            backgroundColor: isSmaller ? "var(--accent-ok)" : "var(--inv-bg)",
            transform: `scaleX(${barScale})`,
          }}
        />
      </div>
    </div>
  );
}
