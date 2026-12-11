"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";

import { endpoints } from "@/lib/api/endpoints";
import { api, apiUpload } from "@/lib/api/fetcher";
import type { LogDataset, LogQueryResult, LogSource, LogSourceCreate } from "@/lib/api/types";

const sourcesKey = (workspaceId: string): readonly unknown[] => [
  "workspaces",
  workspaceId,
  "log-sources",
];
const datasetsKey = (workspaceId: string, sourceId: string): readonly unknown[] => [
  ...sourcesKey(workspaceId),
  sourceId,
  "datasets",
];

export function useLogSources(workspaceId: string): UseQueryResult<LogSource[], Error> {
  return useQuery({
    queryKey: sourcesKey(workspaceId),
    queryFn: () => api<LogSource[]>(endpoints.logSources(workspaceId)),
  });
}

export function useCreateLogSource(
  workspaceId: string,
): UseMutationResult<LogSource, Error, LogSourceCreate> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body) => api<LogSource>(endpoints.logSources(workspaceId), "POST", body),
    onSuccess: () => client.invalidateQueries({ queryKey: sourcesKey(workspaceId) }),
  });
}

export function useDeleteLogSource(
  workspaceId: string,
): UseMutationResult<void, Error, { sourceId: string }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ sourceId }) =>
      api<void>(endpoints.logSource(workspaceId, sourceId), "DELETE"),
    onSuccess: () => client.invalidateQueries({ queryKey: sourcesKey(workspaceId) }),
  });
}

export function useLogDatasets(
  workspaceId: string,
  sourceId: string | null,
): UseQueryResult<LogDataset[], Error> {
  return useQuery({
    queryKey: sourceId === null ? ["log-datasets", "none"] : datasetsKey(workspaceId, sourceId),
    queryFn: () => api<LogDataset[]>(endpoints.logSourceDatasets(workspaceId, sourceId as string)),
    enabled: sourceId !== null,
  });
}

export function useUploadLog(
  workspaceId: string,
): UseMutationResult<LogDataset, Error, { sourceId: string; file: File; format?: string }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ sourceId, file, format }) => {
      const form = new FormData();
      form.append("file", file);
      if (format !== undefined && format !== "") form.append("format", format);
      return apiUpload<LogDataset>(endpoints.logSourceUpload(workspaceId, sourceId), form);
    },
    onSuccess: (_data, { sourceId }) =>
      client.invalidateQueries({ queryKey: datasetsKey(workspaceId, sourceId) }),
  });
}

export function useLogQuery(
  workspaceId: string,
): UseMutationResult<LogQueryResult, Error, { datasetId: string; sql: string }> {
  return useMutation({
    mutationFn: ({ datasetId, sql }) =>
      api<LogQueryResult>(endpoints.logDatasetQuery(workspaceId, datasetId), "POST", { sql }),
  });
}
