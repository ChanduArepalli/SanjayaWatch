"use client";

import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { errorText } from "@/components/feedback/problem";
import { Button } from "@/components/ui/button";
import { UploadIcon } from "@/components/ui/icons";
import { importBundle, readBundleFile } from "@/lib/transfer";
import type { ImportResult } from "@/lib/transfer";

/** A button that opens the file picker and imports a .sanjayawatch.json bundle. */
export function ImportButton({
  path,
  label,
  onDone,
}: {
  path: string;
  label: string;
  onDone: (result: ImportResult) => void;
}): ReactNode {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const run = async (file: File): Promise<void> => {
    setBusy(true);
    try {
      const bundle = await readBundleFile(file);
      const result = await importBundle(path, bundle);
      const extra =
        (result.created_sources ?? []).length > 0
          ? ` New sources to connect: ${(result.created_sources ?? []).join(", ")}.`
          : "";
      toast.success(`Imported.${extra}`);
      onDone(result);
    } catch (error) {
      toast.error(errorText(error).title, { description: errorText(error).detail });
    } finally {
      setBusy(false);
      if (input.current !== null) input.current.value = "";
    }
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file !== undefined) void run(file);
        }}
      />
      <Button onClick={() => input.current?.click()} disabled={busy}>
        <UploadIcon size={16} /> {busy ? "Importing…" : label}
      </Button>
    </>
  );
}
