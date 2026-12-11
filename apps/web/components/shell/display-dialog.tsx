"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { errorText } from "@/components/feedback/problem";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import type { Environment, Workspace } from "@/lib/api/types";
import {
  COMMON_TIMEZONES,
  DATE_STYLE_LABELS,
  REGION_LABELS,
  TIME_STYLE_LABELS,
  resolveDisplay,
} from "@/lib/display/settings";
import type { DisplaySettings } from "@/lib/display/settings";
import { makeFormatters } from "@/lib/display/format";
import { useUpdateEnvironment, useUpdateWorkspace } from "@/lib/queries/workspaces";
import { cn } from "@/lib/cn";

type Level = "workspace" | "environment";
const INHERIT = "__inherit__";

function toForm(settings: DisplaySettings | undefined): Record<string, string> {
  return {
    timezone: settings?.timezone ?? INHERIT,
    date_style: settings?.date_style ?? INHERIT,
    time_style: settings?.time_style ?? INHERIT,
    number_locale: settings?.number_locale ?? INHERIT,
    row_limit:
      settings?.row_limit === null || settings?.row_limit === undefined
        ? ""
        : String(settings.row_limit),
    refresh_seconds:
      settings?.refresh_seconds === null || settings?.refresh_seconds === undefined
        ? ""
        : String(settings.refresh_seconds),
  };
}

function toSettings(form: Record<string, string>): DisplaySettings {
  const value = (key: string): string | null => (form[key] === INHERIT || form[key] === "" ? null : form[key] ?? null);
  const limit = Number(form.row_limit ?? "");
  return {
    timezone: value("timezone"),
    date_style: (value("date_style") as DisplaySettings["date_style"]) ?? null,
    time_style: (value("time_style") as DisplaySettings["time_style"]) ?? null,
    number_locale: (value("number_locale") as DisplaySettings["number_locale"]) ?? null,
    row_limit: (form.row_limit ?? "").trim() === "" ? null : Number.isFinite(limit) ? limit : null,
    refresh_seconds: (form.refresh_seconds ?? "").trim() === "" ? null : Number(form.refresh_seconds),
  };
}

/** Date, time, timezone, number region and the editor's default row limit. Set for the whole
 *  workspace, and optionally overridden for one environment. */
export function DisplayDialog({
  workspace,
  environment,
  open,
  onClose,
}: {
  workspace: Workspace;
  environment: Environment | undefined;
  open: boolean;
  onClose: () => void;
}): ReactNode {
  const updateWorkspace = useUpdateWorkspace(workspace.id);
  const updateEnvironment = useUpdateEnvironment(workspace.id, environment?.id ?? "");
  const [level, setLevel] = useState<Level>("workspace");
  const [wsForm, setWsForm] = useState(() => toForm(workspace.display_settings));
  const [envForm, setEnvForm] = useState(() => toForm(environment?.display_settings));
  const form = level === "workspace" ? wsForm : envForm;
  const setForm = level === "workspace" ? setWsForm : setEnvForm;
  const inheritLabel = level === "workspace" ? "Default" : "Inherit";
  const busy = updateWorkspace.isPending || updateEnvironment.isPending;

  const effective = makeFormatters(
    resolveDisplay(
      level === "workspace" ? toSettings(wsForm) : workspace.display_settings,
      level === "environment" ? toSettings(envForm) : undefined,
    ),
  );
  const sample = effective.cell("2026-12-31T14:05:09Z", "timestamp");
  const sampleNumber = effective.number(100000.5, 1);

  const set = (key: string) => (value: string): void => setForm({ ...form, [key]: value });

  const save = (): void => {
    const body = { display_settings: toSettings(form) as unknown as Record<string, unknown> };
    const run = level === "workspace" ? updateWorkspace : updateEnvironment;
    run.mutate(body as never, {
      onSuccess: () => {
        toast.success(level === "workspace" ? "Workspace format saved" : "Environment format saved");
        onClose();
      },
      onError: (error) => toast.error(errorText(error).title),
    });
  };

  return (
    <Dialog open={open} onClose={onClose} title="Format & timezone" width="max-w-xl">
      <div role="tablist" className="flex gap-1 rounded-full bg-control p-1 text-sm">
        {(["workspace", "environment"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={level === value}
            disabled={value === "environment" && environment === undefined}
            onClick={() => setLevel(value)}
            className={cn(
              "flex-1 rounded-full px-3 py-1.5 font-medium disabled:opacity-40",
              level === value ? "bg-card-solid shadow-sm" : "text-muted-foreground",
            )}
          >
            {value === "workspace" ? "Workspace default" : (environment?.name ?? "Environment")}
          </button>
        ))}
      </div>
      <p className="px-1 text-xs text-muted-foreground">
        {level === "workspace"
          ? "Applies everywhere in this workspace unless an environment overrides it."
          : `Overrides the workspace default for ${environment?.name ?? "this environment"}. “Inherit” uses the workspace value.`}
      </p>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Date format">
          <Select value={form.date_style} onChange={(e) => set("date_style")(e.target.value)}>
            <option value={INHERIT}>{inheritLabel}</option>
            {Object.entries(DATE_STYLE_LABELS).map(([key, labelText]) => (
              <option key={key} value={key}>
                {labelText}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Time format">
          <Select value={form.time_style} onChange={(e) => set("time_style")(e.target.value)}>
            <option value={INHERIT}>{inheritLabel}</option>
            {Object.entries(TIME_STYLE_LABELS).map(([key, labelText]) => (
              <option key={key} value={key}>
                {labelText}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Timezone" hint={level === "workspace" ? "Default is the viewer's local zone." : undefined}>
          <Select value={form.timezone} onChange={(e) => set("timezone")(e.target.value)}>
            <option value={INHERIT}>{level === "workspace" ? "Local (viewer)" : "Inherit"}</option>
            {COMMON_TIMEZONES.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Number region">
          <Select value={form.number_locale} onChange={(e) => set("number_locale")(e.target.value)}>
            <option value={INHERIT}>{inheritLabel}</option>
            {Object.entries(REGION_LABELS).map(([key, labelText]) => (
              <option key={key} value={key}>
                {labelText}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Default row limit (editor)"
          hint="Used by the SELECT * shortcut."
          className="col-span-2"
        >
          <Input
            value={form.row_limit}
            onChange={(e) => set("row_limit")(e.target.value.replace(/[^0-9]/g, ""))}
            inputMode="numeric"
            placeholder={inheritLabel}
            className="w-40"
          />
        </Field>
        <Field
          label="Default reload interval (new queries)"
          hint="Auto-refresh a new query uses until you change it."
          className="col-span-2"
        >
          <Select
            value={form.refresh_seconds}
            onChange={(e) => set("refresh_seconds")(e.target.value)}
            className="w-48"
          >
            <option value="">{inheritLabel}</option>
            <option value="10">Every 10s</option>
            <option value="30">Every 30s</option>
            <option value="60">Every 1m</option>
            <option value="300">Every 5m</option>
            <option value="900">Every 15m</option>
            <option value="3600">Every 1h</option>
          </Select>
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-control p-3 text-sm">
        <span className="text-muted-foreground">Preview</span>
        <span className="tabular-nums">{sample}</span>
        <span className="tabular-nums">{sampleNumber}</span>
      </div>

      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={save} disabled={busy}>
          Save
        </Button>
      </div>
    </Dialog>
  );
}
