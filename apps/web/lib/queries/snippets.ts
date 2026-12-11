import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query";

import { endpoints } from "@/lib/api/endpoints";
import { api } from "@/lib/api/fetcher";
import type { Snippet, SnippetCreate, SnippetUpdate } from "@/lib/api/types";
import { queryKeys } from "@/lib/queries/keys";

export function useSnippets(workspaceId: string): UseQueryResult<Snippet[]> {
  return useQuery({
    queryKey: queryKeys.snippets(workspaceId),
    queryFn: () => api<Snippet[]>(endpoints.snippets(workspaceId)),
  });
}

export function useSaveSnippet(
  workspaceId: string,
): UseMutationResult<Snippet, Error, { id: string | null; body: SnippetCreate | SnippetUpdate }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }) =>
      id === null
        ? api<Snippet>(endpoints.snippets(workspaceId), "POST", body)
        : api<Snippet>(endpoints.snippet(workspaceId, id), "PATCH", body),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.snippets(workspaceId) }),
  });
}

export function useDeleteSnippet(workspaceId: string): UseMutationResult<void, Error, string> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id) => api<void>(endpoints.snippet(workspaceId, id), "DELETE"),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.snippets(workspaceId) }),
  });
}
