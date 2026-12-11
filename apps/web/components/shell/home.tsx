"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";

import { LineLoader } from "@/components/feedback/line-loader";
import { Problem } from "@/components/feedback/problem";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { endpoints } from "@/lib/api/endpoints";
import { api } from "@/lib/api/fetcher";
import type { Environment, Workspace } from "@/lib/api/types";
import { t } from "@/lib/i18n/en";
import { useWorkspaces } from "@/lib/queries/workspaces";
import { routes } from "@/lib/routes";

/** Pick a workspace, or create the first one with its first environment. */
export function Home(): ReactNode {
  const client = useQueryClient();
  const workspaces = useWorkspaces();
  const router = useRouter();
  const [name, setName] = useState("");
  const [environment, setEnvironment] = useState("Production");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const create = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const workspace = await api<Workspace>(endpoints.workspaces(), "POST", { name: name.trim() });
      const env = await api<Environment>(endpoints.environments(workspace.id), "POST", {
        name: environment.trim(),
        is_protected: /prod/i.test(environment),
        color: /prod/i.test(environment) ? "oklch(0.58 0.22 27)" : "oklch(0.62 0.15 150)",
      });
      await client.invalidateQueries({ queryKey: ["workspaces"] });
      router.push(routes.connections(workspace.id, env.id));
    } catch (caught) {
      setError(caught);
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">{t.app.name}</h1>
        <p className="text-sm text-muted-foreground">Live dashboards from your own databases.</p>
      </div>
      {workspaces.isPending ? (
        <LineLoader label={t.common.loading} />
      ) : workspaces.isError ? (
        <Problem error={workspaces.error} />
      ) : (
        <>
          {workspaces.data.length > 0 ? (
            <Card className="divide-y divide-border">
              {workspaces.data.map((w) => (
                <Link key={w.id} href={routes.workspace(w.id)} className="block p-4 font-medium hover:bg-muted">
                  {w.name}
                </Link>
              ))}
            </Card>
          ) : null}
          <Card className="p-5">
            <form onSubmit={(e) => void create(e)} className="flex flex-col gap-3">
              <h2 className="font-medium">{workspaces.data.length === 0 ? "Create your first workspace" : "New workspace"}</h2>
              <Field label="Workspace" hint="Usually one product or system, e.g. Shop backend.">
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </Field>
              <Field label="First environment" hint="Add staging and others later from the top bar.">
                <Input value={environment} onChange={(e) => setEnvironment(e.target.value)} required />
              </Field>
              {error !== null ? <Problem error={error} compact /> : null}
              <Button type="submit" variant="primary" disabled={busy} className="self-start">
                {busy ? "Creating…" : "Create workspace"}
              </Button>
            </form>
          </Card>
        </>
      )}
    </main>
  );
}

/** /w/{id}: go to the workspace's default environment. */
export function WorkspaceRedirect({ workspaceId }: { workspaceId: string }): ReactNode {
  const router = useRouter();
  const [problem, setProblem] = useState<unknown>(null);

  useEffect(() => {
    let cancelled = false;
    api<Environment[]>(endpoints.environments(workspaceId))
      .then((envs) => {
        if (cancelled) return;
        const target = envs.find((e) => e.is_default) ?? envs[0];
        if (target === undefined) {
          setProblem(new Error("This workspace has no environments."));
        } else {
          router.replace(routes.dashboards(workspaceId, target.id));
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) setProblem(caught);
      });
    return () => {
      cancelled = true;
    };
  }, [router, workspaceId]);

  if (problem !== null) {
    return (
      <main className="mx-auto w-full max-w-xl p-6">
        <Problem error={problem} action={<Link href={routes.home()}>Back to workspaces</Link>} />
      </main>
    );
  }
  return <LineLoader label={t.common.loading} />;
}
