"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { ResultView } from "@/components/charts/visualisation";
import { LineLoader } from "@/components/feedback/line-loader";
import { Problem, errorText } from "@/components/feedback/problem";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/field";
import { AlignIcon, CopyIcon, GridIcon, PauseIcon, PlayIcon, QueryIcon, TableIcon } from "@/components/ui/icons";
import type { Question, QuestionCreate, Visualisation } from "@/lib/api/types";
import { t } from "@/lib/i18n/en";
import { useConnections, useDatabaseSchema, useLiveQuery } from "@/lib/queries/connections";
import type { RunQueryInput } from "@/lib/queries/connections";
import { useSaveQuestion } from "@/lib/queries/questions";
import { useDisplay } from "@/lib/display/context";
import { routes } from "@/lib/routes";
import { formatSql } from "@/lib/sql/format";

import { AddToDashboard } from "./add-to-dashboard";
import { SnippetsDialog } from "./snippets-dialog";
import { ResizeHandle, useStoredWidth } from "./resize-handle";
import { SqlAutocomplete } from "./sql-autocomplete";
import { RefreshSelect, RefreshStatus } from "./refresh";
import { SchemaBrowser } from "./schema-browser";
import {
  ChartTypePicker,
  cleanVisualisation,
  DEFAULT_VISUALISATION,
  VisualisationSettings,
} from "./visualisation-settings";

const PRIMARY = "";
const STARTER_SQL = "select now() as checked_at, count(*) as connections\nfrom pg_stat_activity";

/** Write SQL, see it as a chart that refreshes on its timer, save it, put it on a dashboard. */
export function QueryEditor({
  workspaceId,
  environmentId,
  question,
}: {
  workspaceId: string;
  environmentId: string;
  question: Question | null;
}): ReactNode {
  const router = useRouter();
  const display = useDisplay();
  const connections = useConnections(workspaceId, environmentId);
  const save = useSaveQuestion(workspaceId);
  const textarea = useRef<HTMLTextAreaElement>(null);

  const [name, setName] = useState(question?.name ?? "");
  const [sql, setSql] = useState(question?.query ?? STARTER_SQL);
  const [sourceId, setSourceId] = useState<string>(question?.source_id ?? PRIMARY);
  const [visualisation, setVisualisation] = useState<Visualisation>(
    question?.visualisation ?? DEFAULT_VISUALISATION,
  );
  const [refresh, setRefresh] = useState<number | null>(
    question?.refresh_seconds ?? display.settings.refresh_seconds,
  );
  const [run, setRun] = useState<RunQueryInput | null>(
    question === null ? null : { sql: question.query, source_id: question.source_id },
  );
  const [live, setLive] = useState(true);
  const [showTable, setShowTable] = useState(false);
  const [adding, setAdding] = useState(false);
  const [snippetsOpen, setSnippetsOpen] = useState(false);
  const [schemaWidth, setSchemaWidth] = useStoredWidth("sw.schemaWidth", 240);

  const result = useLiveQuery(workspaceId, environmentId, run, refresh, live);

  const connected = (connections.data ?? []).filter((row) => row.connection !== null);
  const primary = connected.find((row) => row.connection?.is_primary);
  const browsingSource = sourceId === PRIMARY ? (primary?.source.id ?? null) : sourceId;
  const schema = useDatabaseSchema(workspaceId, environmentId, browsingSource);
  const dirty =
    question === null ||
    question.name !== name ||
    question.query !== sql ||
    (question.source_id ?? PRIMARY) !== sourceId ||
    question.refresh_seconds !== refresh ||
    JSON.stringify(question.visualisation) !== JSON.stringify(visualisation);

  // Run the starter query once a database is connected, so a new editor is never blank.
  const started = useRef(false);
  useEffect(() => {
    if (!started.current && question === null && primary !== undefined) {
      started.current = true;
      setRun({ sql, source_id: null });
    }
  }, [primary, question, sql]);

  const execute = (): void => {
    const next = { sql: sql.trim(), source_id: sourceId === PRIMARY ? null : sourceId };
    if (next.sql === "") return;
    if (run !== null && run.sql === next.sql && run.source_id === next.source_id) {
      void result.refetch();
    } else {
      setRun(next);
    }
  };

  const insert = (text: string): void => {
    const element = textarea.current;
    if (element === null) {
      setSql((current) => `${current}${text}`);
      return;
    }
    const start = element.selectionStart;
    const end = element.selectionEnd;
    const next = `${sql.slice(0, start)}${text}${sql.slice(end)}`;
    setSql(next);
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(start + text.length, start + text.length);
    });
  };

  // "SELECT *" on a table: drop a starter query in when the editor is empty or untouched, else
  // insert the clause at the cursor so it can go into a subquery.
  const selectStar = (qualified: string): void => {
    const trimmed = sql.trim();
    if (trimmed === "" || trimmed === STARTER_SQL.trim()) {
      setSql(`select * from ${qualified}\nlimit ${display.settings.row_limit}`);
      textarea.current?.focus();
    } else {
      insert(`select * from ${qualified}`);
    }
  };

  const onSave = async (): Promise<void> => {
    const body: QuestionCreate = {
      name: name.trim() || "Untitled query",
      query: sql,
      source_id: sourceId === PRIMARY ? null : sourceId,
      visualisation: cleanVisualisation(visualisation),
      refresh_seconds: refresh,
    };
    try {
      const saved = await save.mutateAsync({ id: question?.id ?? null, body });
      setName(saved.name);
      toast.success(question === null ? "Query saved" : "Changes saved");
      if (question === null) {
        // Next keeps this route mounted in the background; start the next "new query" clean.
        setName("");
        setSql(STARTER_SQL);
        setSourceId(PRIMARY);
        setVisualisation(DEFAULT_VISUALISATION);
        setRefresh(display.settings.refresh_seconds);
        setRun(null);
        started.current = false;
        router.replace(routes.question(workspaceId, environmentId, saved.id));
      }
    } catch (error) {
      toast.error(errorText(error).title, { description: errorText(error).detail });
    }
  };

  const duplicate = async (): Promise<void> => {
    if (question === null) return;
    const body: QuestionCreate = {
      name: `${name || "Untitled query"} (copy)`,
      query: sql,
      source_id: sourceId === PRIMARY ? null : sourceId,
      visualisation: cleanVisualisation(visualisation),
      refresh_seconds: refresh,
      parameters: question.parameters,
    };
    try {
      const created = await save.mutateAsync({ id: null, body });
      toast.success("Query duplicated");
      router.push(routes.question(workspaceId, environmentId, created.id));
    } catch (error) {
      toast.error(errorText(error).title);
    }
  };

  const columns = result.data?.columns ?? [];
  const label = useMemo(
    () => `${name || "Query result"}: ${visualisation.type} chart`,
    [name, visualisation.type],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name this query, e.g. Orders per hour"
          aria-label="Query name"
          className="h-10 min-w-60 flex-1 text-base font-medium lg:max-w-md"
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            aria-label="Database"
            className="w-64"
          >
            <option value={PRIMARY}>
              Primary database{primary !== undefined ? ` (${primary.source.name})` : ""}
            </option>
            {(connections.data ?? []).map((row) => (
              <option key={row.source.id} value={row.source.id} disabled={row.connection === null}>
                {row.source.name}
                {row.connection === null ? " — not connected here" : ""}
              </option>
            ))}
          </Select>
          <RefreshSelect value={refresh} onChange={setRefresh} />
          <Button variant="primary" onClick={() => void onSave()} disabled={save.isPending || !dirty}>
            {save.isPending ? "Saving…" : question === null ? "Save query" : dirty ? "Save changes" : "Saved"}
          </Button>
          <Button
            onClick={() => void duplicate()}
            disabled={question === null || save.isPending}
            title={question === null ? "Save the query first" : "Duplicate this query"}
          >
            <CopyIcon size={16} /> Duplicate
          </Button>
          <Button onClick={() => setSnippetsOpen(true)} title="Reusable SQL snippets">
            <QueryIcon size={16} /> Snippets
          </Button>
          <Button onClick={() => setAdding(true)} disabled={question === null} title={question === null ? "Save the query first" : undefined}>
            <GridIcon /> Add to dashboard
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
        <Card
          className="hidden h-[34rem] shrink-0 p-3 lg:block"
          style={{ width: schemaWidth }}
        >
          <SchemaBrowser
            workspaceId={workspaceId}
            environmentId={environmentId}
            sourceId={browsingSource}
            onInsert={insert}
            onSelectStar={selectStar}
          />
        </Card>
        <ResizeHandle
          width={schemaWidth}
          min={180}
          max={560}
          onResize={setSchemaWidth}
          label="Resize the table browser"
        />

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <Card className="flex flex-col gap-2 p-3">
            <SqlAutocomplete
              value={sql}
              onChange={setSql}
              onRun={execute}
              onFormat={() => setSql((current) => formatSql(current))}
              tables={schema.data?.tables ?? []}
              textareaRef={textarea}
              ariaLabel="SQL query"
              className="min-h-44 resize-y font-mono text-[13px] leading-5"
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" onClick={execute} disabled={sql.trim() === ""}>
                <PlayIcon /> Run
              </Button>
              <Button
                onClick={() => setSql((current) => formatSql(current))}
                disabled={sql.trim() === ""}
                title="Auto-align / format the SQL (Shift+Alt+F)"
              >
                <AlignIcon size={15} /> Format
              </Button>
              <span className="text-xs text-muted-foreground">
                Ctrl + Enter to run · read-only, one statement
              </span>
              {result.data !== undefined ? (
                <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                  {t.results.rows(result.data.row_count, result.data.truncated)} ·{" "}
                  {t.results.duration(result.data.duration_ms)} · {result.data.source.name}
                </span>
              ) : null}
            </div>
          </Card>

          <Card className="@container flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <ChartTypePicker
                value={visualisation.type}
                onChange={(type) => setVisualisation({ ...visualisation, type })}
              />
              {visualisation.type !== "table" ? (
                <Button size="sm" variant="ghost" onClick={() => setShowTable(!showTable)} aria-pressed={showTable}>
                  <TableIcon size={14} /> {showTable ? t.results.viewChart : t.results.viewTable}
                </Button>
              ) : null}
              <div className="ml-auto flex items-center gap-2">
                {refresh !== null && run !== null ? (
                  <Button size="sm" variant="ghost" onClick={() => setLive(!live)} aria-pressed={!live}>
                    {live ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
                    {live ? "Pause live" : "Resume live"}
                  </Button>
                ) : null}
                {run !== null ? (
                  <RefreshStatus
                    refreshSeconds={refresh}
                    updatedAt={result.dataUpdatedAt}
                    fetching={result.isFetching}
                    live={live}
                    onRefresh={() => void result.refetch()}
                  />
                ) : null}
              </div>
            </div>

            <div className="h-[22rem]">
              {run === null ? (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  {connections.isPending
                    ? t.common.loading
                    : primary === undefined
                      ? "Connect a database first, then run a query."
                      : "Run the query to see the result."}
                </div>
              ) : result.isError ? (
                <Problem error={result.error} />
              ) : result.data === undefined ? (
                <LineLoader label="Running query…" />
              ) : (
                <ResultView
                  columns={result.data.columns}
                  rows={result.data.rows}
                  visualisation={visualisation}
                  showTable={showTable}
                  label={label}
                  detail={{ workspaceId, environmentId, sourceId: browsingSource }}
                  onReorder={(column_order) => setVisualisation({ ...visualisation, column_order })}
                />
              )}
            </div>

            {columns.length > 0 ? (
              <VisualisationSettings columns={columns} value={visualisation} onChange={setVisualisation} />
            ) : null}
          </Card>
        </div>
      </div>

      <SnippetsDialog
        open={snippetsOpen}
        onClose={() => setSnippetsOpen(false)}
        workspaceId={workspaceId}
        onInsert={insert}
      />

      {question !== null ? (
        <AddToDashboard
          workspaceId={workspaceId}
          environmentId={environmentId}
          questionId={question.id}
          chartType={visualisation.type}
          open={adding}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </div>
  );
}
