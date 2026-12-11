import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "destructive";
type Size = "sm" | "md" | "icon";

const variants: Record<Variant, string> = {
  primary:
    "bg-primary text-primary-foreground shadow-[0_8px_20px_-10px_var(--primary)] hover:brightness-110",
  secondary:
    "border-[1.5px] border-[var(--glass-border)] bg-control text-foreground shadow-sm backdrop-blur-md hover:bg-card-solid",
  ghost: "text-foreground hover:bg-control",
  destructive: "bg-destructive text-primary-foreground hover:brightness-110",
};

const sizes: Record<Size, string> = {
  sm: "h-8 gap-1.5 px-3.5 text-xs",
  md: "h-10 gap-2 px-5 text-sm",
  icon: "h-10 w-10 justify-center",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
};

/** Pill buttons. Primary carries the workspace accent; everything else is frosted glass. */
export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps): ReactNode {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full font-medium whitespace-nowrap transition disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}
