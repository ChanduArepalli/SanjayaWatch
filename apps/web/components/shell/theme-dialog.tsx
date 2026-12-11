"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { errorText } from "@/components/feedback/problem";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CheckIcon } from "@/components/ui/icons";
import type { Workspace } from "@/lib/api/types";
import { useUpdateWorkspace } from "@/lib/queries/workspaces";
import {
  DEFAULT_ACCENT,
  PRESETS,
  formatOklch,
  hexToOklch,
  normalise,
  oklchToHex,
  parseOklch,
} from "@/lib/theme/accent";

import { AccentStyle } from "./accent-style";

/** Pick the workspace's theme colour: a preset or any colour. Everyone in the workspace sees it. */
export function ThemeDialog({
  workspace,
  open,
  onClose,
}: {
  workspace: Workspace;
  open: boolean;
  onClose: () => void;
}): ReactNode {
  const update = useUpdateWorkspace(workspace.id);
  const current = workspace.theme_color ?? DEFAULT_ACCENT;
  const [choice, setChoice] = useState(current);
  const parsed = parseOklch(choice) ?? parseOklch(DEFAULT_ACCENT);
  const hex = parsed === null ? "#3b82f6" : oklchToHex(parsed);

  const save = (color: string | null): void => {
    update.mutate(
      { theme_color: color },
      {
        onSuccess: () => {
          toast.success("Theme colour saved for this workspace");
          onClose();
        },
        onError: (error) => toast.error(errorText(error).title),
      },
    );
  };

  return (
    <Dialog open={open} onClose={onClose} title="Theme colour">
      {open ? <AccentStyle color={choice} /> : null}
      <p className="text-sm text-muted-foreground">
        Applies to everyone who opens <strong className="text-foreground">{workspace.name}</strong>. Text on
        the colour is kept readable automatically.
      </p>
      <div role="radiogroup" aria-label="Preset colours" className="grid grid-cols-4 gap-3">
        {PRESETS.map((preset) => {
          const selected = preset.color === choice;
          const swatch = parseOklch(preset.color);
          return (
            <button
              key={preset.name}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setChoice(preset.color)}
              className={`flex flex-col items-center gap-1.5 rounded-2xl p-2 text-xs hover:bg-control ${selected ? "bg-control" : ""}`}
            >
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full text-white shadow-sm"
                style={{
                  background: `radial-gradient(circle at 32% 28%, oklch(0.92 ${(swatch?.c ?? 0.1) * 0.4} ${swatch?.h ?? 250}), ${preset.color} 72%)`,
                }}
              >
                {selected ? <CheckIcon size={16} /> : null}
              </span>
              {preset.name}
            </button>
          );
        })}
      </div>
      <label className="flex items-center gap-3 rounded-2xl bg-control p-3 text-sm">
        <input
          type="color"
          value={hex}
          onChange={(event) => {
            const picked = hexToOklch(event.target.value);
            if (picked !== null) setChoice(formatOklch(normalise(picked)));
          }}
          className="h-10 w-14 cursor-pointer rounded-xl border-0 bg-transparent"
          aria-label="Custom colour"
        />
        <span className="flex flex-col">
          <span className="font-medium">Custom colour</span>
          <span className="font-mono text-xs text-muted-foreground">{choice}</span>
        </span>
      </label>
      <div className="flex items-center gap-3 rounded-2xl bg-control p-3">
        <span className="orb h-9 w-9 shrink-0" aria-hidden="true" />
        <span className="flex-1 text-sm text-muted-foreground">Preview</span>
        <Button variant="primary" size="sm" tabIndex={-1}>
          Primary action
        </Button>
      </div>
      <div className="flex justify-between gap-2">
        <Button variant="ghost" onClick={() => save(null)} disabled={update.isPending || workspace.theme_color === null}>
          Reset to default
        </Button>
        <div className="flex gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => save(choice)} disabled={update.isPending}>
            Save colour
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
