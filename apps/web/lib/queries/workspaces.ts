import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query";

import { endpoints } from "@/lib/api/endpoints";
import { api } from "@/lib/api/fetcher";
import type { Environment, Workspace } from "@/lib/api/types";
import { queryKeys } from "@/lib/queries/keys";

export function useWorkspaces(): UseQueryResult<Workspace[]> {
  return useQuery({
    queryKey: queryKeys.workspaces,
    queryFn: () => api<Workspace[]>(endpoints.workspaces()),
  });
}

export function useWorkspace(workspaceId: string): UseQueryResult<Workspace> {
  return useQuery({
    queryKey: [...queryKeys.workspaces, workspaceId],
    queryFn: () => api<Workspace>(endpoints.workspace(workspaceId)),
  });
}

export function useEnvironments(workspaceId: string): UseQueryResult<Environment[]> {
  return useQuery({
    queryKey: queryKeys.environments(workspaceId),
    queryFn: () => api<Environment[]>(endpoints.environments(workspaceId)),
  });
}

export function useCreateWorkspace(): UseMutationResult<Workspace, Error, { name: string }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body) => api<Workspace>(endpoints.workspaces(), "POST", body),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.workspaces }),
  });
}

export type EnvironmentInput = { name: string; is_protected: boolean; color?: string };

export function useUpdateEnvironment(
  workspaceId: string,
  environmentId: string,
): UseMutationResult<Environment, Error, { display_settings: Record<string, unknown> }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body) =>
      api<Environment>(endpoints.environment(workspaceId, environmentId), "PATCH", body),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.environments(workspaceId) }),
  });
}

export function useCreateEnvironment(
  workspaceId: string,
): UseMutationResult<Environment, Error, EnvironmentInput> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body) => api<Environment>(endpoints.environments(workspaceId), "POST", body),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.environments(workspaceId) }),
  });
}

export function useUpdateWorkspace(
  workspaceId: string,
): UseMutationResult<
  Workspace,
  Error,
  { name?: string; theme_color?: string | null; display_settings?: Record<string, unknown> }
> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body) => api<Workspace>(endpoints.workspace(workspaceId), "PATCH", body),
    onSuccess: (workspace) => {
      client.setQueryData([...queryKeys.workspaces, workspaceId], workspace);
      return client.invalidateQueries({ queryKey: queryKeys.workspaces });
    },
  });
}
