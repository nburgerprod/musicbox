import { type ReactNode, useEffect, useRef, useState } from "react";
import { icons } from "../icons";

interface NumberProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onCommit: (v: number) => void;
}

/** Commits on Enter, blur or the arrows' settling, so half-typed numbers never take effect. */
export function NumberField({ label, value, min, max, step = 1, unit, onCommit }: NumberProps) {
  const shown = String(+value.toFixed(2));
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const v = Number(text);
    if (text.trim() === "" || !Number.isFinite(v)) return setText(shown);
    const clamped = Math.min(max, Math.max(min, v));
    setText(String(clamped));
    if (String(clamped) !== shown) onCommit(clamped);
  };
  return (
    <label className="field">
      <span>{label}</span>
      <span className="input">
        <input
          type="number"
          inputMode="decimal"
          {...{ min, max, step }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
        />
        {unit && <span className="unit">{unit}</span>}
      </span>
    </label>
  );
}

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (!el.open) el.showModal();
  }, []);
  return (
    <dialog ref={ref} className={wide ? "wide" : ""} aria-label={title} onClose={onClose}>
      <header>
        <h2>{title}</h2>
        <button className="btn round" aria-label="Close" onClick={onClose}>
          {icons.close}
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function download(data: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fileName = (title: string) => title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "music-box";
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
