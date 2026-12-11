"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { LineLoader } from "@/components/feedback/line-loader";
import { EmptyState, Problem, errorText } from "@/components/feedback/problem";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { GridIcon } from "@/components/ui/icons";
import { endpoints } from "@/lib/api/endpoints";
import { ImportButton } from "@/components/transfer/import-button";
import { useCreateDashboard, useDashboards } from "@/lib/queries/dashboards";
import { routes } from "@/lib/routes";

export function DashboardList({ workspaceId, environmentId }: { workspaceId: string; environmentId: string }): ReactNode {
  const dashboards = useDashboards(workspaceId);
  const create = useCreateDashboard(workspaceId);
  const router = useRouter();
  const [name, setName] = useState("");

  const submit = (): void => {
    create.mutate(
      { name: name.trim() },
      {
        onSuccess: (created) => router.push(routes.dashboard(workspaceId, environmentId, created.id)),
        onError: (error) => toast.error(errorText(error).title),
      },
    );
  };

  if (dashboards.isPending) return <LineLoader label="Loading dashboards…" />;
  if (dashboards.isError) return <Problem error={dashboards.error} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <h1 className="mr-auto text-xl font-semibold">Dashboards</h1>
        <ImportButton
          path={endpoints.dashboardsImport(workspaceId)}
          label="Import dashboard"
          onDone={(result) => {
            if (result.dashboard_id != null)
              router.push(routes.dashboard(workspaceId, environmentId, result.dashboard_id));
          }}
        />
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() !== "") submit();
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New dashboard name" aria-label="New dashboard name" className="w-60" />
          <Button type="submit" variant="primary" disabled={name.trim() === "" || create.isPending}>
            Create
          </Button>
        </form>
      </div>
      {dashboards.data.length === 0 ? (
        <EmptyState title="No dashboards yet" body="Create one, then add saved queries to it as live charts and tables." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {dashboards.data.map((d) => (
            <Link key={d.id} href={routes.dashboard(workspaceId, environmentId, d.id)}>
              <Card className="flex h-full items-start gap-3 p-4 hover:border-primary">
                <GridIcon className="mt-0.5 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="truncate font-medium">{d.name}</p>
                  {d.description !== null ? <p className="text-sm text-muted-foreground">{d.description}</p> : null}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
