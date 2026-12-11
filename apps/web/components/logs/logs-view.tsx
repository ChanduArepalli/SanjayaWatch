"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { ResultView } from "@/components/charts/visualisation";
import { DEFAULT_VISUALISATION } from "@/components/queries/visualisation-settings";
import { errorText } from "@/components/feedback/problem";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PlusIcon, UploadIcon } from "@/components/ui/icons";
import type { Cell, LogDataset, LogQueryResult, LogSource, ResultColumn } from "@/lib/api/types";
import {
  useCreateLogSource,
  useLogDatasets,
  useLogQuery,
  useLogSources,
  useUploadLog,
} from "@/lib/queries/log-streams";

const FORMATS = [
  { value: "combined", label: "Nginx combined" },
  { value: "common", label: "Nginx common" },
  { value: "custom", label: "Custom log_format…" },
];
const DEFAULT_SQL = "select * from logs limit 100";

function inferType(rows: Cell[][], index: number): string {
  for (const row of rows) {
    const value = row[index];
    if (value === null || value === undefined) continue;
    if (typeof value === "number") return "number";
    if (typeof value === "boolean") return "boolean";
    return "text";
  }
  return "text";
}

export function LogsView({
  workspaceId,
}: {
  workspaceId: string;
  environmentId: string;
}): ReactNode {
  const sources = useLogSources(workspaceId);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const activeSource = sources.data?.find((s) => s.id === sourceId) ?? null;
  const datasets = useLogDatasets(workspaceId, sourceId);
  const [datasetId, setDatasetId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Keep a dataset selected as data loads.
  const activeDataset =
    datasets.data?.find((d) => d.id === datasetId) ?? datasets.data?.[0] ?? null;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Logs</h1>
          <p className="text-sm text-muted-foreground">
            Upload a log file, parse it, and query it with SQL.
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <PlusIcon size={14} /> New source
        </Button>
      </header>

      <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
        <aside className="flex flex-col gap-2">
          <Card className="flex flex-col gap-1 p-2">
            <div className="px-2 py-1 text-xs font-medium text-muted-foreground">Log sources</div>
            {sources.data?.length === 0 ? (
              <p className="px-2 py-2 text-sm text-muted-foreground">No sources yet.</p>
            ) : (
              sources.data?.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSourceId(s.id);
                    setDatasetId(null);
                  }}
                  className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm ${s.id === sourceId ? "bg-muted font-medium" : "hover:bg-muted/60"}`}
                >
                  <span className="truncate">{s.name}</span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{s.engine}</span>
                </button>
              ))
            )}
          </Card>

          {activeSource !== null ? (
            <Card className="flex flex-col gap-1 p-2">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-xs font-medium text-muted-foreground">Datasets</span>
                {activeSource.engine === "upload" ? (
                  <button
                    type="button"
                    onClick={() => setUploading(true)}
                    className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-accent-ink hover:bg-muted"
                  >
                    <UploadIcon size={12} /> Upload
                  </button>
                ) : null}
              </div>
              {datasets.data?.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">No datasets yet.</p>
              ) : (
                datasets.data?.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDatasetId(d.id)}
                    className={`flex flex-col rounded-lg px-2 py-1.5 text-left ${d.id === activeDataset?.id ? "bg-muted" : "hover:bg-muted/60"}`}
                  >
                    <span className="truncate text-sm">{d.name}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {d.parsed_rows.toLocaleString()} parsed
                      {d.unparsed_rows > 0 ? ` · ${d.unparsed_rows} unparsed` : ""}
                    </span>
                  </button>
                ))
              )}
            </Card>
          ) : null}
        </aside>

        <section className="min-w-0">
          {activeDataset !== null ? (
            <DatasetPanel workspaceId={workspaceId} dataset={activeDataset} />
          ) : (
            <Card className="flex h-48 items-center justify-center p-6 text-sm text-muted-foreground">
              {activeSource === null
                ? "Pick or create a log source to get started."
                : "Upload a log file to create a dataset."}
            </Card>
          )}
        </section>
      </div>

      {creating ? (
        <CreateSourceDialog workspaceId={workspaceId} onClose={() => setCreating(false)} />
      ) : null}
      {uploading && activeSource !== null ? (
        <UploadDialog
          workspaceId={workspaceId}
          source={activeSource}
          onClose={() => setUploading(false)}
          onUploaded={(id) => setDatasetId(id)}
        />
      ) : null}
    </div>
  );
}

function DatasetPanel({
  workspaceId,
  dataset,
}: {
  workspaceId: string;
  dataset: LogDataset;
}): ReactNode {
  const [sql, setSql] = useState(DEFAULT_SQL);
  const run = useLogQuery(workspaceId);
  const [result, setResult] = useState<LogQueryResult | null>(null);

  const execute = (): void => {
    run.mutate(
      { datasetId: dataset.id, sql },
      {
        onSuccess: (data) => setResult(data),
        onError: (error) => toast.error(errorText(error).title),
      },
    );
  };

  const rows = useMemo<Cell[][]>(() => (result?.rows ?? []) as unknown as Cell[][], [result]);
  const columns = useMemo<ResultColumn[]>(
    () => (result?.columns ?? []).map((name, i) => ({ name, type: inferType(rows, i) })),
    [result, rows],
  );

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <h2 className="truncate text-lg font-semibold">{dataset.name}</h2>
        <span className="text-xs text-muted-foreground">
          {dataset.rows.toLocaleString()} rows · {(dataset.bytes / 1024).toFixed(0)} KB
        </span>
      </div>
      <Textarea
        value={sql}
        onChange={(e) => setSql(e.target.value)}
        rows={3}
        className="w-full resize-y rounded-2xl border border-border bg-card-solid p-3 font-mono text-xs"
      />
      <div className="flex items-center gap-2">
        <Button variant="primary" onClick={execute} disabled={run.isPending}>
          {run.isPending ? "Running…" : "Run"}
        </Button>
        <span className="text-xs text-muted-foreground">
          Query the parsed rows as the table <code>logs</code> (read-only, DuckDB).
        </span>
      </div>
      {result !== null ? (
        <div className="min-h-0">
          <ResultView
            columns={columns}
            rows={rows}
            visualisation={DEFAULT_VISUALISATION}
            showTable
            label={dataset.name}
          />
        </div>
      ) : null}
    </Card>
  );
}

function CreateSourceDialog({
  workspaceId,
  onClose,
}: {
  workspaceId: string;
  onClose: () => void;
}): ReactNode {
  const create = useCreateLogSource(workspaceId);
  const [name, setName] = useState("");
  const [format, setFormat] = useState("combined");

  return (
    <Dialog open onClose={onClose} title="New log source">
      <Field label="Name">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="nginx access" autoFocus />
      </Field>
      <Field label="Default format">
        <Select value={format} onChange={(e) => setFormat(e.target.value)}>
          {FORMATS.filter((f) => f.value !== "custom").map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          disabled={name.trim() === "" || create.isPending}
          onClick={() =>
            create.mutate(
              { name: name.trim(), engine: "upload", format },
              {
                onSuccess: onClose,
                onError: (error) => toast.error(errorText(error).title),
              },
            )
          }
        >
          Create
        </Button>
      </div>
    </Dialog>
  );
}

function UploadDialog({
  workspaceId,
  source,
  onClose,
  onUploaded,
}: {
  workspaceId: string;
  source: LogSource;
  onClose: () => void;
  onUploaded: (datasetId: string) => void;
}): ReactNode {
  const upload = useUploadLog(workspaceId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [useCustom, setUseCustom] = useState(false);
  const [custom, setCustom] = useState("");

  const submit = (): void => {
    if (file === null) return;
    const format = useCustom ? custom.trim() : undefined;
    upload.mutate(
      { sourceId: source.id, file, ...(format !== undefined && format !== "" ? { format } : {}) },
      {
        onSuccess: (dataset) => {
          onUploaded(dataset.id);
          onClose();
        },
        onError: (error) => toast.error(errorText(error).title),
      },
    );
  };

  return (
    <Dialog open onClose={onClose} title={`Upload to ${source.name}`}>
      <Field label="Log file">
        <input
          ref={fileRef}
          type="file"
          accept=".log,.txt,text/plain"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-sm"
        />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={useCustom} onChange={(e) => setUseCustom(e.target.checked)} />
        Use a custom log_format (otherwise the source default is used)
      </label>
      {useCustom ? (
        <Field label="log_format" hint="Paste the nginx log_format, e.g. $remote_addr [$time_local] …">
          <Textarea
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            rows={2}
            className="w-full resize-y rounded-2xl border border-border bg-card-solid p-2 font-mono text-xs"
          />
        </Field>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={file === null || upload.isPending} onClick={submit}>
          {upload.isPending ? "Uploading…" : "Upload & parse"}
        </Button>
      </div>
    </Dialog>
  );
}
