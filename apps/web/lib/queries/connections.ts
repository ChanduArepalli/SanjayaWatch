import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query";

import { endpoints } from "@/lib/api/endpoints";
import { api } from "@/lib/api/fetcher";
import type {
  Connection,
  ConnectionTest,
  ConnectionWrite,
  DatabaseSchema,
  QueryResult,
  Source,
  SourceConnection,
} from "@/lib/api/types";
import { queryKeys } from "@/lib/queries/keys";

export function useConnections(
  workspaceId: string,
  environmentId: string,
): UseQueryResult<SourceConnection[]> {
  return useQuery({
    queryKey: queryKeys.connections(workspaceId, environmentId),
    queryFn: () => api<SourceConnection[]>(endpoints.connections(workspaceId, environmentId)),
  });
}

export function useCreateSource(
  workspaceId: string,
): UseMutationResult<Source, Error, { name: string }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body) => api<Source>(endpoints.sources(workspaceId), "POST", body),
    onSuccess: () => client.invalidateQueries({ queryKey: ["workspaces", workspaceId] }),
  });
}

export function useSaveConnection(
  workspaceId: string,
  environmentId: string,
): UseMutationResult<Connection, Error, { sourceId: string; body: ConnectionWrite }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ sourceId, body }) =>
      api<Connection>(endpoints.connection(workspaceId, environmentId, sourceId), "PUT", body),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: queryKeys.connections(workspaceId, environmentId) }),
  });
}

export function useTestConnection(
  workspaceId: string,
  environmentId: string,
): UseMutationResult<ConnectionTest, Error, string> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (sourceId) =>
      api<ConnectionTest>(endpoints.connectionTest(workspaceId, environmentId, sourceId), "POST"),
    onSettled: () =>
      client.invalidateQueries({ queryKey: queryKeys.connections(workspaceId, environmentId) }),
  });
}

export function useSetPrimary(
  workspaceId: string,
  environmentId: string,
): UseMutationResult<Connection, Error, string> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (sourceId) =>
      api<Connection>(endpoints.connectionPrimary(workspaceId, environmentId, sourceId), "POST"),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: queryKeys.connections(workspaceId, environmentId) }),
  });
}

export function useDatabaseSchema(
  workspaceId: string,
  environmentId: string,
  sourceId: string | null,
): UseQueryResult<DatabaseSchema> {
  return useQuery({
    queryKey: queryKeys.schema(workspaceId, environmentId, sourceId ?? "none"),
    queryFn: () =>
      api<DatabaseSchema>(
        endpoints.connectionSchema(workspaceId, environmentId, sourceId ?? ""),
      ),
    enabled: sourceId !== null,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

export type RunQueryInput = { sql: string; source_id: string | null };

/**
 * An ad-hoc query that keeps itself fresh: re-runs every `refreshSeconds` while the tab is
 * visible and `live` is on. `input` null means nothing has been run yet.
 */
export function useLiveQuery(
  workspaceId: string,
  environmentId: string,
  input: RunQueryInput | null,
  refreshSeconds: number | null,
  live: boolean,
): UseQueryResult<QueryResult> {
  return useQuery({
    queryKey: [
      "workspaces",
      workspaceId,
      "environments",
      environmentId,
      "adhoc",
      input?.source_id ?? "primary",
      input?.sql ?? "",
    ],
    queryFn: () =>
      api<QueryResult>(endpoints.queries(workspaceId, environmentId), "POST", input),
    enabled: input !== null,
    refetchInterval: live && refreshSeconds !== null ? refreshSeconds * 1000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    staleTime: 0,
    retry: false,
  });
}

export function useRunQuery(
  workspaceId: string,
  environmentId: string,
): UseMutationResult<QueryResult, Error, RunQueryInput> {
  return useMutation({
    mutationFn: (body) =>
      api<QueryResult>(endpoints.queries(workspaceId, environmentId), "POST", body),
  });
}
