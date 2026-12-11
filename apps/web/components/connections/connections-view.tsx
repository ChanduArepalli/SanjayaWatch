"use client";

import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { toast } from "sonner";

import { LineLoader } from "@/components/feedback/line-loader";
import { EmptyState, Problem, errorText } from "@/components/feedback/problem";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { CheckIcon, DatabaseIcon, PlusIcon } from "@/components/ui/icons";
import { ApiError } from "@/lib/api/fetcher";
import type { ConnectionWrite, Environment, SourceConnection } from "@/lib/api/types";
import {
  useConnections,
  useCreateSource,
  useSaveConnection,
  useSetPrimary,
  useTestConnection,
} from "@/lib/queries/connections";
import { useEnvironments } from "@/lib/queries/workspaces";

type Editing = { mode: "new" } | { mode: "edit"; row: SourceConnection };

const SSL_MODES: ConnectionWrite["ssl_mode"][] = ["require", "verify-full", "verify-ca", "prefer", "disable"];

function ConnectionDialog({
  editing,
  environment,
  workspaceId,
  onClose,
}: {
  editing: Editing;
  environment: Environment;
  workspaceId: string;
  onClose: () => void;
}): ReactNode {
  const createSource = useCreateSource(workspaceId);
  const save = useSaveConnection(workspaceId, environment.id);
  const test = useTestConnection(workspaceId, environment.id);
  const existing = editing.mode === "edit" ? editing.row.connection : null;
  const [name, setName] = useState(editing.mode === "edit" ? editing.row.source.name : "main-db");
  const [form, setForm] = useState({
    host: existing?.host ?? "",
    port: String(existing?.port ?? 5432),
    database: existing?.database ?? "",
    username: existing?.username ?? "",
    password: "",
    ssl_mode: (existing?.ssl_mode ?? "require") as ConnectionWrite["ssl_mode"],
  });
  const [error, setError] = useState<unknown>(null);
  const busy = createSource.isPending || save.isPending || test.isPending;
  const set = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value });

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setError(null);
    try {
      const sourceId =
        editing.mode === "edit"
          ? editing.row.source.id
          : (await createSource.mutateAsync({ name: name.trim() })).id;
      const body: ConnectionWrite = {
        host: form.host.trim(),
        port: Number(form.port),
        database: form.database.trim(),
        username: form.username.trim(),
        ssl_mode: form.ssl_mode,
        ...(form.password !== "" ? { password: form.password } : {}),
      };
      await save.mutateAsync({ sourceId, body });
      const result = await test.mutateAsync(sourceId);
      if (result.ok) {
        toast.success(`Connected to ${name}`, {
          description: `${result.server_version ?? ""} · ${result.latency_ms} ms`,
        });
        onClose();
      } else {
        setError(new ApiError(502, "connections.unreachable", "Saved, but the test failed", result.error ?? undefined));
      }
    } catch (caught) {
      setError(caught);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={editing.mode === "new" ? `Add a database to ${environment.name}` : `${name} in ${environment.name}`}
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
        {editing.mode === "new" ? (
          <Field
            label="Source name"
            hint="Lowercase, e.g. main-db. Dashboards refer to this name, so each environment can point it at its own database."
          >
            <Input value={name} onChange={(e) => setName(e.target.value)} required pattern="[a-z0-9]+(-[a-z0-9]+)*" />
          </Field>
        ) : null}
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <Field label="Host" hint="A database on the Docker host itself: host.docker.internal">
            <Input value={form.host} onChange={(e) => set("host")(e.target.value)} required placeholder="db.internal" />
          </Field>
          <Field label="Port">
            <Input value={form.port} onChange={(e) => set("port")(e.target.value)} required inputMode="numeric" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Database">
            <Input value={form.database} onChange={(e) => set("database")(e.target.value)} required />
          </Field>
          <Field label="SSL">
            <Select value={form.ssl_mode} onChange={(e) => set("ssl_mode")(e.target.value)}>
              {SSL_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="User" hint="Use a read-only role.">
            <Input value={form.username} onChange={(e) => set("username")(e.target.value)} required autoComplete="off" />
          </Field>
          <Field label="Password" hint={existing?.has_password === true ? "Leave empty to keep the saved one." : "Stored encrypted; never shown again."}>
            <Input type="password" value={form.password} onChange={(e) => set("password")(e.target.value)} autoComplete="new-password" />
          </Field>
        </div>
        {error !== null ? <Problem error={error} compact /> : null}
        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? "Connecting…" : "Save and test"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function statusBadge(row: SourceConnection): ReactNode {
  if (row.connection === null) return <Badge>Not connected here</Badge>;
  if (row.connection.status === "ok") return <Badge tone="good"><CheckIcon size={12} /> Reachable</Badge>;
  if (row.connection.status === "failing") return <Badge tone="bad">Failing</Badge>;
  return <Badge>Not tested</Badge>;
}

export function ConnectionsView({
  workspaceId,
  environmentId,
}: {
  workspaceId: string;
  environmentId: string;
}): ReactNode {
  const environments = useEnvironments(workspaceId);
  const connections = useConnections(workspaceId, environmentId);
  const test = useTestConnection(workspaceId, environmentId);
  const primary = useSetPrimary(workspaceId, environmentId);
  const [editing, setEditing] = useState<Editing | null>(null);
  const environment = environments.data?.find((e) => e.id === environmentId);

  if (connections.isPending || environments.isPending) return <LineLoader label="Loading connections…" />;
  if (connections.isError) return <Problem error={connections.error} />;
  if (environment === undefined) return null;

  const runTest = (row: SourceConnection): void => {
    test.mutate(row.source.id, {
      onSuccess: (result) =>
        result.ok
          ? toast.success(`${row.source.name} is reachable`, { description: `${result.latency_ms} ms` })
          : toast.error(`${row.source.name} failed`, { description: result.error ?? undefined }),
      onError: (error) => toast.error(errorText(error).title),
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-xl font-semibold">Connections</h1>
          <p className="text-sm text-muted-foreground">
            Databases for <strong className="text-foreground">{environment.name}</strong>. Each environment has its own
            connection for the same source name; the primary one answers queries that don&apos;t name a source.
          </p>
        </div>
        <Button variant="primary" className="ml-auto" onClick={() => setEditing({ mode: "new" })}>
          <PlusIcon /> Add database
        </Button>
      </div>

      {connections.data.length === 0 ? (
        <EmptyState
          title="No databases yet"
          body="Add a PostgreSQL database. SanjayaWatch only reads from it, with a time limit and a row limit on every query."
          action={<Button variant="primary" onClick={() => setEditing({ mode: "new" })}>Add database</Button>}
        />
      ) : (
        <Card className="divide-y divide-border">
          {connections.data.map((row) => (
            <div key={row.source.id} className="flex flex-wrap items-center gap-3 p-4">
              <DatabaseIcon className="text-muted-foreground" />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{row.source.name}</span>
                  {row.connection?.is_primary === true ? <Badge tone="info">Primary</Badge> : null}
                  {statusBadge(row)}
                </div>
                <span className="truncate text-xs text-muted-foreground">
                  {row.connection === null
                    ? "Connect it in this environment to use it here."
                    : `${row.connection.username}@${row.connection.host}:${row.connection.port}/${row.connection.database} · ssl ${row.connection.ssl_mode}`}
                </span>
                {row.connection?.status === "failing" && row.connection.last_error !== null ? (
                  <span className="text-xs break-words text-destructive">{row.connection.last_error}</span>
                ) : null}
              </div>
              <div className="flex gap-2">
                {row.connection !== null ? (
                  <>
                    <Button size="sm" onClick={() => runTest(row)} disabled={test.isPending}>
                      Test
                    </Button>
                    {!row.connection.is_primary ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          primary.mutate(row.source.id, {
                            onError: (error) => toast.error(errorText(error).title),
                          })
                        }
                      >
                        Make primary
                      </Button>
                    ) : null}
                  </>
                ) : null}
                <Button size="sm" variant={row.connection === null ? "primary" : "secondary"} onClick={() => setEditing({ mode: "edit", row })}>
                  {row.connection === null ? "Connect" : "Edit"}
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}

      {editing !== null ? (
        <ConnectionDialog
          key={editing.mode === "edit" ? editing.row.source.id : "new"}
          editing={editing}
          environment={environment}
          workspaceId={workspaceId}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
