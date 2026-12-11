"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

/** Remember a panel width across visits (per key). Falls back to the default when storage is
 *  unavailable or empty — browser storage can throw or be cleared, so every access is guarded. */
export function useStoredWidth(key: string, fallback: number): [number, (w: number) => void] {
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(key);
      if (saved !== null) {
        const n = Number(saved);
        // Sync the remembered width from storage after mount (SSR renders the default first).
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (Number.isFinite(n)) setWidth(n);
      }
    } catch {
      /* storage unavailable — keep the default */
    }
  }, [key]);
  const set = useCallback(
    (w: number) => {
      setWidth(w);
      try {
        window.localStorage.setItem(key, String(Math.round(w)));
      } catch {
        /* ignore */
      }
    },
    [key],
  );
  return [width, set];
}

/** A vertical bar the user drags to resize the panel to its left. `onResize` receives the new
 *  width in pixels, clamped to [min, max]. Keyboard: arrow keys nudge by 16px. */
export function ResizeHandle({
  width,
  min,
  max,
  onResize,
  label = "Resize panel",
}: {
  width: number;
  min: number;
  max: number;
  onResize: (width: number) => void;
  label?: string;
}): ReactNode {
  const start = useRef<{ x: number; w: number } | null>(null);
  const clamp = useCallback((w: number) => Math.min(max, Math.max(min, w)), [min, max]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    event.preventDefault();
    start.current = { x: event.clientX, w: width };
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (start.current === null) return;
    onResize(clamp(start.current.w + (event.clientX - start.current.x)));
  };
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>): void => {
    start.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "ArrowLeft") onResize(clamp(width - 16));
    else if (event.key === "ArrowRight") onResize(clamp(width + 16));
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={Math.round(width)}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onKeyDown={onKeyDown}
      className="group relative hidden w-2 shrink-0 cursor-col-resize items-stretch lg:flex"
    >
      <span className="mx-auto w-px bg-border transition-colors group-hover:bg-accent-ink group-focus:bg-accent-ink" />
    </div>
  );
}
