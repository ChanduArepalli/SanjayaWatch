"use client";

import { useState } from "react";
import type { ReactNode } from "react";

import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { PlusIcon } from "@/components/ui/icons";
import type { DashboardFilter } from "@/lib/api/types";
import { TIME_PRESETS } from "@/lib/dashboards/filters";
import type { FilterState, TimePresetId } from "@/lib/dashboards/filters";
import { cn } from "@/lib/cn";
import { selectChevron } from "@/components/ui/field";

const pill = "h-9 rounded-full border border-border bg-card-solid px-3 text-sm";

/** One filter control (value input, dropdown, or time-range preset). */
function FilterControl({
  filter,
  state,
  onChange,
}: {
  filter: DashboardFilter;
  state: FilterState;
  onChange: (next: FilterState) => void;
}): ReactNode {
  if (filter.type === "time_range") {
    const preset = state.preset ?? ((filter.default as TimePresetId | "custom" | null) ?? "1h");
    return (
      <div className="flex items-center gap-1.5">
        <select
          value={preset}
          onChange={(e) => onChange({ preset: e.target.value as TimePresetId | "custom" })}
          aria-label={filter.label}
          className={cn(selectChevron, pill, "pr-8")}
        >
          {TIME_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
          <option value="custom">Custom range…</option>
        </select>
        {preset === "custom" ? (
          <>
            <input
              type="datetime-local"
              value={state.from ?? ""}
              onChange={(e) => onChange({ ...state, preset: "custom", from: e.target.value })}
              aria-label={`${filter.label} from`}
              className={pill}
            />
            <span className="text-xs text-muted-foreground">→</span>
            <input
              type="datetime-local"
              value={state.to ?? ""}
              onChange={(e) => onChange({ ...state, preset: "custom", to: e.target.value })}
              aria-label={`${filter.label} to`}
              className={pill}
            />
          </>
        ) : null}
      </div>
    );
  }
  if (filter.type === "select") {
    return (
      <select
        value={state.value ?? filter.default ?? ""}
        onChange={(e) => onChange({ value: e.target.value })}
        aria-label={filter.label}
        className={cn(selectChevron, pill, "pr-8")}
      >
        <option value="">All</option>
        {(filter.options ?? []).map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }
  return (
    <input
      type={filter.type === "date" ? "date" : filter.type === "number" ? "number" : "text"}
      value={state.value ?? filter.default ?? ""}
      onChange={(e) => onChange({ value: e.target.value })}
      placeholder={filter.label}
      aria-label={filter.label}
      className={pill}
    />
  );
}

/** The row of filters above a dashboard's cards, plus an editor to define them. */
export function FilterBar({
  filters,
  states,
  onState,
  onSaveFilters,
  saving,
}: {
  filters: DashboardFilter[];
  states: Record<string, FilterState>;
  onState: (id: string, next: FilterState) => void;
  onSaveFilters: (filters: DashboardFilter[]) => void;
  saving: boolean;
}): ReactNode {
  const [editing, setEditing] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-control/60 p-2">
      {filters.length === 0 ? (
        <span className="px-1 text-xs text-muted-foreground">No filters yet.</span>
      ) : (
        filters.map((filter) => (
          <label key={filter.id} className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{filter.label}</span>
            <FilterControl
              filter={filter}
              state={states[filter.id] ?? {}}
              onChange={(next) => onState(filter.id, next)}
            />
          </label>
        ))
      )}
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-accent-ink hover:bg-card-solid"
      >
        <PlusIcon size={12} /> Edit filters
      </button>
      <FilterEditor
        open={editing}
        onClose={() => setEditing(false)}
        filters={filters}
        onSave={(next) => {
          onSaveFilters(next);
          setEditing(false);
        }}
        saving={saving}
      />
    </div>
  );
}

const ID_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Add, edit and remove a dashboard's filters. */
function FilterEditor({
  open,
  onClose,
  filters,
  onSave,
  saving,
}: {
  open: boolean;
  onClose: () => void;
  filters: DashboardFilter[];
  onSave: (filters: DashboardFilter[]) => void;
  saving: boolean;
}): ReactNode {
  const [draft, setDraft] = useState<DashboardFilter[]>(filters);
  // Re-seed the draft each time the dialog opens.
  const [wasOpen, setWasOpen] = useState(false);
  if (open && !wasOpen) {
    setDraft(filters);
    setWasOpen(true);
  }
  if (!open && wasOpen) setWasOpen(false);

  const edit = (i: number, patch: Partial<DashboardFilter>): void =>
    setDraft(draft.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const add = (): void =>
    setDraft([
      ...draft,
      {
        id: `filter_${draft.length + 1}`,
        label: "New filter",
        type: "time_range",
        default: null,
        options: [],
        since_var: "since",
        until_var: "until",
      },
    ]);

  const valid =
    draft.every((f) => ID_RE.test(f.id) && f.label.trim().length > 0) &&
    new Set(draft.map((f) => f.id)).size === draft.length;

  return (
    <Dialog open={open} onClose={onClose} title="Dashboard filters" width="max-w-3xl">
      <div className="flex flex-col gap-3 p-4">
        {draft.map((f, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-2xl bg-control p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={f.label}
                onChange={(e) => edit(i, { label: e.target.value })}
                placeholder="Label"
                className="w-40"
              />
              <Select
                value={f.type}
                onChange={(e) => edit(i, { type: e.target.value as DashboardFilter["type"] })}
                className="w-40"
              >
                <option value="time_range">Time range</option>
                <option value="date">Date</option>
                <option value="select">Dropdown</option>
                <option value="text">Text</option>
                <option value="number">Number</option>
              </Select>
              <button
                type="button"
                onClick={() => setDraft(draft.filter((_, j) => j !== i))}
                className="ml-auto rounded-full px-2 py-0.5 text-xs text-muted-foreground hover:text-destructive"
              >
                Remove
              </button>
            </div>
            {f.type === "time_range" ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>fills</span>
                <Input
                  value={f.since_var}
                  onChange={(e) => edit(i, { since_var: e.target.value })}
                  aria-label="Since variable"
                  className="w-28"
                />
                <span>and</span>
                <Input
                  value={f.until_var}
                  onChange={(e) => edit(i, { until_var: e.target.value })}
                  aria-label="Until variable"
                  className="w-28"
                />
                <span>— use as {`{{${f.since_var}}}`} / {`{{${f.until_var}}}`} in card queries</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>variable</span>
                <Input
                  value={f.id}
                  onChange={(e) => edit(i, { id: e.target.value })}
                  aria-label="Variable name"
                  className="w-32"
                  aria-invalid={!ID_RE.test(f.id)}
                />
                <span>— use as {`{{${f.id}}}`}</span>
                {f.type === "select" ? (
                  <Input
                    value={(f.options ?? []).join(", ")}
                    onChange={(e) =>
                      edit(i, {
                        options: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="options, comma-separated"
                    aria-label="Dropdown options"
                    className="flex-1"
                  />
                ) : null}
              </div>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={add}
          className="inline-flex w-fit items-center gap-1 rounded-full px-2 py-1 text-xs text-accent-ink hover:bg-control"
        >
          <PlusIcon size={12} /> Add filter
        </button>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={() => onSave(draft)}>
            {saving ? "Saving…" : "Save filters"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
