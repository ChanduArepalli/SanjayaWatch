import type { ReactNode } from "react";

import { AlertIcon } from "@/components/ui/icons";
import { ApiError } from "@/lib/api/fetcher";

export function errorText(error: unknown): { title: string; detail: string | undefined } {
  if (error instanceof ApiError) {
    return { title: error.message, detail: error.detail };
  }
  return { title: "Something went wrong", detail: error instanceof Error ? error.message : undefined };
}

/** An API problem shown in place of the content it blocked. */
export function Problem({
  error,
  action,
  compact = false,
}: {
  error: unknown;
  action?: ReactNode;
  compact?: boolean;
}): ReactNode {
  const { title, detail } = errorText(error);
  return (
    <div
      role="alert"
      className={`flex gap-3 ${compact ? "p-3" : "glass rounded-[var(--radius-card)] p-5"}`}
    >
      <AlertIcon className="mt-0.5 shrink-0 text-destructive" />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-sm font-medium">{title}</p>
        {detail !== undefined ? (
          <p className="text-sm break-words whitespace-pre-wrap text-muted-foreground">{detail}</p>
        ) : null}
        {action !== undefined ? <div className="pt-1">{action}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}): ReactNode {
  return (
    <div className="glass flex flex-col items-center gap-2 rounded-[var(--radius-card)] px-6 py-14 text-center">
      <p className="font-medium">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{body}</p>
      {action !== undefined ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}
