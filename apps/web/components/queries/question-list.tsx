"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { errorText } from "@/components/feedback/problem";
import { LineLoader } from "@/components/feedback/line-loader";
import { EmptyState, Problem } from "@/components/feedback/problem";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { CopyIcon, DatabaseIcon, DownloadIcon, PlusIcon, QueryIcon } from "@/components/ui/icons";
import { t } from "@/lib/i18n/en";
import { endpoints } from "@/lib/api/endpoints";
import { ImportButton } from "@/components/transfer/import-button";
import { useQuestions, useSaveQuestion } from "@/lib/queries/questions";
import { queryKeys } from "@/lib/queries/keys";
import { downloadBundle } from "@/lib/transfer";
import { tablesInSql } from "@/lib/sql/tables";
import { useQueryClient } from "@tanstack/react-query";
import { routes } from "@/lib/routes";

import { CHART_TYPES } from "./visualisation-settings";

export function QuestionList({ workspaceId, environmentId }: { workspaceId: string; environmentId: string }): ReactNode {
  const questions = useQuestions(workspaceId);
  const save = useSaveQuestion(workspaceId);
  const router = useRouter();
  const client = useQueryClient();

  const duplicate = (id: string): void => {
    const q = questions.data?.find((item) => item.id === id);
    if (q === undefined) return;
    save.mutate(
      {
        id: null,
        body: {
          name: `${q.name} (copy)`,
          query: q.query,
          source_id: q.source_id,
          visualisation: q.visualisation,
          refresh_seconds: q.refresh_seconds,
          parameters: q.parameters,
        },
      },
      {
        onSuccess: (created) => {
          toast.success("Query duplicated");
          router.push(routes.question(workspaceId, environmentId, created.id));
        },
        onError: (error) => toast.error(errorText(error).title),
      },
    );
  };

  if (questions.isPending) return <LineLoader label="Loading saved queries…" />;
  if (questions.isError) return <Problem error={questions.error} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold">Saved queries</h1>
        <div className="ml-auto flex gap-2">
          <Button
            onClick={() => void downloadBundle(endpoints.workspaceExport(workspaceId), "workspace")}
            title="Export every saved query and dashboard as one file (no connections)"
          >
            <DownloadIcon size={16} /> Export all
          </Button>
          <ImportButton
            path={endpoints.workspaceImport(workspaceId)}
            label="Import"
            onDone={() => {
              // An import can add questions and dashboards; refresh only those lists, not the
              // database schema or connections.
              void client.invalidateQueries({ queryKey: queryKeys.questions(workspaceId) });
              void client.invalidateQueries({ queryKey: queryKeys.dashboards(workspaceId) });
            }}
          />
          <Link href={routes.newQuestion(workspaceId, environmentId)}>
            <Button variant="primary">
              <PlusIcon /> New query
            </Button>
          </Link>
        </div>
      </div>
      {questions.data.length === 0 ? (
        <EmptyState title="No saved queries yet" body="Write a SQL query, pick a chart and a refresh timer, and save it." />
      ) : (
        <Card className="divide-y divide-border">
          {questions.data.map((q) => {
            const tables = tablesInSql(q.query);
            return (
              <div key={q.id} className="flex flex-wrap items-center gap-3 p-4 hover:bg-control">
                <Link
                  href={routes.question(workspaceId, environmentId, q.id)}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <QueryIcon className="shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{q.name}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      {tables.map((table) => (
                        <span
                          key={table}
                          className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[11px] text-accent-foreground"
                        >
                          <DatabaseIcon size={11} />
                          {table}
                        </span>
                      ))}
                      {tables.length === 0 ? (
                        <span className="truncate font-mono text-xs text-muted-foreground">
                          {q.query.replace(/\s+/g, " ")}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </Link>
                <Badge>{CHART_TYPES.find((c) => c.value === q.visualisation.type)?.label}</Badge>
                <Badge tone={q.refresh_seconds !== null ? "info" : "neutral"}>
                  {q.refresh_seconds !== null ? t.refresh.every(q.refresh_seconds) : "Manual refresh"}
                </Badge>
                <button
                  type="button"
                  onClick={() => void downloadBundle(endpoints.questionExport(workspaceId, q.id), q.name)}
                  aria-label={`Export ${q.name}`}
                  title="Export"
                  className="rounded-full p-2 text-muted-foreground hover:bg-card-solid hover:text-foreground"
                >
                  <DownloadIcon size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => duplicate(q.id)}
                  disabled={save.isPending}
                  aria-label={`Duplicate ${q.name}`}
                  title="Duplicate"
                  className="rounded-full p-2 text-muted-foreground hover:bg-card-solid hover:text-foreground"
                >
                  <CopyIcon size={16} />
                </button>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
