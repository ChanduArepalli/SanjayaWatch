import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query";

import { endpoints } from "@/lib/api/endpoints";
import { api } from "@/lib/api/fetcher";
import type { Question, QuestionCreate, QuestionRun } from "@/lib/api/types";
import { queryKeys } from "@/lib/queries/keys";

export function useQuestions(workspaceId: string): UseQueryResult<Question[]> {
  return useQuery({
    queryKey: queryKeys.questions(workspaceId),
    queryFn: () => api<Question[]>(endpoints.questions(workspaceId)),
  });
}

export function useQuestion(workspaceId: string, questionId: string): UseQueryResult<Question> {
  return useQuery({
    queryKey: queryKeys.question(workspaceId, questionId),
    queryFn: () => api<Question>(endpoints.question(workspaceId, questionId)),
  });
}

/**
 * Fresh data for a saved question in one environment. Re-runs every `refresh_seconds` while the
 * tab is visible; pauses in background tabs so an idle dashboard does not load the database.
 */
export function useQuestionRun(
  workspaceId: string,
  environmentId: string,
  questionId: string,
  refreshSeconds: number | null,
  live = true,
  values?: Record<string, string | number>,
): UseQueryResult<QuestionRun> {
  const hasValues = values !== undefined && Object.keys(values).length > 0;
  return useQuery({
    queryKey: [...queryKeys.questionRun(workspaceId, environmentId, questionId), values ?? null],
    queryFn: () =>
      api<QuestionRun>(
        endpoints.questionRun(workspaceId, environmentId, questionId),
        "POST",
        hasValues ? { values } : undefined,
      ),
    refetchInterval: !live || refreshSeconds === null ? false : refreshSeconds * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export function useSaveQuestion(
  workspaceId: string,
): UseMutationResult<Question, Error, { id: string | null; body: QuestionCreate }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }) =>
      id === null
        ? api<Question>(endpoints.questions(workspaceId), "POST", body)
        : api<Question>(endpoints.question(workspaceId, id), "PATCH", body),
    // Only the saved-queries list and this question change on save — never the database schema
    // or connections. Invalidating the whole workspace tree would re-read the DB schema (slow on
    // large databases) on every save.
    onSuccess: (saved) => {
      void client.invalidateQueries({ queryKey: queryKeys.questions(workspaceId) });
      void client.invalidateQueries({ queryKey: queryKeys.question(workspaceId, saved.id) });
    },
  });
}

export function useDeleteQuestion(workspaceId: string): UseMutationResult<void, Error, string> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id) => api<void>(endpoints.question(workspaceId, id), "DELETE"),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.questions(workspaceId) }),
  });
}
