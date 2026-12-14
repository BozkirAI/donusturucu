import { useState } from "preact/hooks";
import { copyToClipboard } from "../lib/format";
import { IconCheck, IconCopy, IconDownload } from "./Icons";

interface CopyButtonProps {
  text: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
  disabled?: boolean;
}

export function CopyButton({
  text,
  label = "Kopyala",
  copiedLabel = "Kopyalandı",
  className = "btn-subtle px-3 py-1.5 text-xs",
  disabled = false,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    if (!text || disabled) return;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <button
      type="button"
      onClick={onCopy}
      disabled={disabled || !text}
      className={`pressable inline-flex items-center gap-1.5 ${className}`}
      aria-label={copied ? copiedLabel : label}
    >
      <span className="icon-morph-wrap">
        <span className="icon-morph-item" data-active={String(!copied)}>
          <IconCopy size={14} />
        </span>
        <span className="icon-morph-item" data-active={String(copied)}>
          <IconCheck size={14} />
        </span>
      </span>
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}

interface DownloadActionButtonProps {
  onClick: () => void | Promise<void>;
  label: string;
  doneLabel?: string;
  className?: string;
  disabled?: boolean;
}

export function DownloadActionButton({
  onClick,
  label,
  doneLabel = "İndirildi",
  className = "btn-ink px-3.5 py-2 text-xs",
  disabled = false,
}: DownloadActionButtonProps) {
  const [done, setDone] = useState(false);

  const handle = async () => {
    if (disabled) return;
    await onClick();
    setDone(true);
    setTimeout(() => setDone(false), 1600);
  };

  return (
    <button
      type="button"
      onClick={handle}
      disabled={disabled}
      className={`pressable inline-flex items-center gap-1.5 ${className}`}
    >
      <span className="icon-morph-wrap">
        <span className="icon-morph-item" data-active={String(!done)}>
          <IconDownload size={14} />
        </span>
        <span className="icon-morph-item" data-active={String(done)}>
          <IconCheck size={14} />
        </span>
      </span>
      <span>{done ? doneLabel : label}</span>
    </button>
  );
}
