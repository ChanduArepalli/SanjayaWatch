"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { DotsIcon } from "./icons";

export type MenuItem =
  | { kind: "item"; label: string; onSelect: () => void; danger?: boolean; checked?: boolean }
  | { kind: "label"; label: string }
  | { kind: "separator" };

/** A small action menu: Escape or a click outside closes it; arrow keys move between items. */
export function Menu({ label, items }: { label: string; items: MenuItem[] }): ReactNode {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent): void => {
      if (root.current !== null && !root.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => {
    if (open) {
      root.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    }
  }, [open]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const buttons = [...(root.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = buttons[(index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length];
    next?.focus();
  };

  return (
    <div ref={root} className="relative" onKeyDown={onKeyDown}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="rounded-full p-1.5 text-muted-foreground hover:bg-control hover:text-foreground"
      >
        <DotsIcon size={16} />
      </button>
      {open ? (
        <div
          role="menu"
          className="glass-strong absolute top-full right-0 z-30 mt-2 min-w-48 rounded-2xl p-1.5 text-sm"
        >
          {items.map((item, i) =>
            item.kind === "separator" ? (
              <div key={`s${i}`} className="my-1 h-px bg-border" />
            ) : item.kind === "label" ? (
              <p key={`l${i}`} className="px-2 pt-1.5 pb-0.5 text-xs text-muted-foreground">
                {item.label}
              </p>
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-1.5 text-left hover:bg-muted focus:bg-muted focus:outline-none ${item.danger === true ? "text-destructive" : ""}`}
              >
                {item.label}
                {item.checked === true ? <span aria-hidden="true">✓</span> : null}
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}
