"use client";

import { cloneElement, useId } from "react";
import type {
  ComponentProps,
  ReactElement,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

import { cn } from "@/lib/cn";

const width = (className: string | undefined): string =>
  /(^|\s)(w-|max-w-|flex-1)/.test(className ?? "") ? "" : "w-full";

const control =
  "border-[1.5px] border-[var(--glass-border)] bg-control px-4 text-sm text-foreground shadow-sm backdrop-blur-md placeholder:text-muted-foreground disabled:opacity-60";

/**
 * One consistent dropdown chevron for every `<select>` in the app. The browser's native arrow
 * differs in size, colour and position across platforms; this hides it (`appearance-none`) and
 * paints a single muted chevron at a fixed size and position instead. Add `pr-*` on the select so
 * text never runs under it. Used by `Select` and by the few bespoke selects that can't use it.
 */
export const selectChevron = "select-chevron";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>): ReactNode {
  return <input className={cn(control, width(className), "h-10 rounded-full", className)} {...props} />;
}

export function Textarea({
  className,
  ...props
}: ComponentProps<"textarea">): ReactNode {
  return <textarea className={cn(control, width(className), "rounded-3xl py-3", className)} {...props} />;
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>): ReactNode {
  return (
    <select
      className={cn(control, selectChevron, width(className), "h-10 rounded-full pr-9", className)}
      {...props}
    >
      {children}
    </select>
  );
}

/** A labelled control. The hint or error is linked with aria-describedby, so screen readers
 *  announce it as a description, not as part of the field's name. */
export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  children: ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>;
  className?: string;
}): ReactNode {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;
  const control = cloneElement(children, {
    id,
    ...(note !== undefined ? { "aria-describedby": noteId } : {}),
    ...(error !== undefined ? { "aria-invalid": true } : {}),
  });
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="px-1 text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {control}
      {note !== undefined ? (
        <p id={noteId} className={cn("px-1 text-xs", error !== undefined ? "text-destructive" : "text-muted-foreground")}>
          {note}
        </p>
      ) : null}
    </div>
  );
}
