"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, RefObject } from "react";

import { ColumnsIcon, QueryIcon, TableIcon } from "@/components/ui/icons";
import type { TableInfo } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { applySuggestion, suggestions } from "@/lib/sql/complete";
import type { Suggestion } from "@/lib/sql/complete";

/** Measure where a caret index sits inside a textarea, by mirroring its text and styles. */
function caretCoords(textarea: HTMLTextAreaElement, position: number): { top: number; left: number } {
  const mirror = document.createElement("div");
  const style = getComputedStyle(textarea);
  for (const prop of [
    "boxSizing", "width", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth",
    "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "textTransform",
    "wordSpacing", "tabSize",
  ] as const) {
    const source = style.getPropertyValue(prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`));
    mirror.style.setProperty(prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`), source);
  }
  mirror.style.position = "absolute";
  mirror.style.visibility = "hidden";
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.overflowWrap = "break-word";
  mirror.style.top = "0";
  mirror.style.left = "0";
  mirror.textContent = textarea.value.slice(0, position);
  const marker = document.createElement("span");
  marker.textContent = textarea.value.slice(position) || ".";
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  const top = marker.offsetTop - textarea.scrollTop;
  const left = marker.offsetLeft - textarea.scrollLeft;
  const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.3;
  document.body.removeChild(mirror);
  return { top: top + lineHeight + 4, left };
}

const ICON: Record<Suggestion["kind"], (p: { size?: number; className?: string }) => ReactNode> = {
  table: TableIcon,
  column: ColumnsIcon,
  keyword: QueryIcon,
};

/** A SQL textarea with a caret-anchored autocomplete dropdown of tables, columns and keywords. */
export function SqlAutocomplete({
  value,
  onChange,
  onRun,
  onFormat,
  tables,
  textareaRef,
  rows = 7,
  className,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  onRun: () => void;
  onFormat?: () => void;
  tables: TableInfo[];
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  rows?: number;
  className?: string;
  ariaLabel: string;
}): ReactNode {
  const [caret, setCaret] = useState(0);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const wrap = useRef<HTMLDivElement>(null);

  const { token, items } = useMemo(
    () => suggestions(value, caret, tables),
    [value, caret, tables],
  );

  useLayoutEffect(() => {
    if (open && items.length > 0 && textareaRef.current !== null) {
      setCoords(caretCoords(textareaRef.current, token.from));
    }
  }, [open, items.length, token.from, value, textareaRef]);

  const showing = open && items.length > 0;
  const activeIndex = Math.min(active, Math.max(0, items.length - 1));

  const accept = (index: number): void => {
    const item = items[index];
    if (item === undefined || textareaRef.current === null) return;
    const next = applySuggestion(value, token, item);
    onChange(next.sql);
    setOpen(false);
    requestAnimationFrame(() => {
      const element = textareaRef.current;
      if (element !== null) {
        element.focus();
        element.setSelectionRange(next.caret, next.caret);
        setCaret(next.caret);
      }
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (showing) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActive((a) => (a + 1) % items.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActive((a) => (a - 1 + items.length) % items.length);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        accept(activeIndex);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
    }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      setOpen(false);
      onRun();
      return;
    }
    // Shift+Alt+F — auto-align / format the SQL.
    if (onFormat !== undefined && event.altKey && event.shiftKey && event.key.toLowerCase() === "f") {
      event.preventDefault();
      setOpen(false);
      onFormat();
      return;
    }
    // Tab indents instead of leaving the field (Shift+Tab outdents). With no suggestion open.
    if (event.key === "Tab") {
      event.preventDefault();
      setOpen(false);
      const el = event.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const INDENT = "  ";
      const restore = (s: number, e: number): void => {
        requestAnimationFrame(() => {
          const node = textareaRef.current;
          if (node === null) return;
          node.focus();
          node.setSelectionRange(s, e);
          setCaret(s);
        });
      };
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      if (start === end && !event.shiftKey) {
        onChange(value.slice(0, start) + INDENT + value.slice(start));
        restore(start + INDENT.length, start + INDENT.length);
        return;
      }
      // Indent/outdent every line the selection touches (or just the caret's line).
      const tail = value.indexOf("\n", end);
      const lineEnd = tail === -1 ? value.length : tail;
      const block = value.slice(lineStart, lineEnd);
      const changed = event.shiftKey
        ? block.replace(/^ {1,2}/gm, "")
        : block.replace(/^/gm, INDENT);
      if (changed === block) return;
      onChange(value.slice(0, lineStart) + changed + value.slice(lineEnd));
      restore(lineStart, lineStart + changed.length);
    }
  };

  const sync = (target: HTMLTextAreaElement): void => {
    setCaret(target.selectionStart);
    setOpen(true);
  };

  return (
    <div ref={wrap} className="relative">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setActive(0);
          sync(e.target);
        }}
        onKeyUp={(e) => setCaret(e.currentTarget.selectionStart)}
        onClick={(e) => setCaret(e.currentTarget.selectionStart)}
        onKeyDown={onKeyDown}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        spellCheck={false}
        rows={rows}
        aria-label={ariaLabel}
        aria-autocomplete="list"
        className={cn(
          "w-full rounded-3xl border-[1.5px] border-[var(--glass-border)] bg-control px-4 py-3 text-foreground shadow-sm backdrop-blur-md",
          className,
        )}
      />
      {showing ? (
        <ul
          role="listbox"
          className="glass-strong absolute z-30 max-h-64 w-max min-w-64 max-w-[32rem] overflow-auto rounded-2xl p-1 text-sm"
          style={{ top: coords.top, left: coords.left }}
        >
          {items.map((item, index) => {
            const Icon = ICON[item.kind];
            return (
              <li key={`${item.kind}-${item.label}`}>
                <button
                  type="button"
                  role="option"
                  aria-selected={index === activeIndex}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    accept(index);
                  }}
                  onMouseEnter={() => setActive(index)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left",
                    index === activeIndex ? "bg-accent text-accent-foreground" : "hover:bg-control",
                  )}
                >
                  <Icon size={14} className="shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">{item.label}</span>
                  {item.detail !== undefined ? (
                    <span className="shrink-0 text-[10px] text-muted-foreground">{item.detail}</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
