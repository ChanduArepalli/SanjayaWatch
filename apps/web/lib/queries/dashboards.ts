import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query";

import { endpoints } from "@/lib/api/endpoints";
import { api } from "@/lib/api/fetcher";
import type {
  Card,
  CardCreate,
  CardLayout,
  Dashboard,
  DashboardDetail,
  DashboardFilter,
  DashboardPage,
} from "@/lib/api/types";
import { queryKeys } from "@/lib/queries/keys";

export function useDashboards(workspaceId: string): UseQueryResult<Dashboard[]> {
  return useQuery({
    queryKey: queryKeys.dashboards(workspaceId),
    queryFn: () => api<Dashboard[]>(endpoints.dashboards(workspaceId)),
  });
}

export function useDashboard(
  workspaceId: string,
  dashboardId: string,
): UseQueryResult<DashboardDetail> {
  return useQuery({
    queryKey: queryKeys.dashboard(workspaceId, dashboardId),
    queryFn: () => api<DashboardDetail>(endpoints.dashboard(workspaceId, dashboardId)),
  });
}

export function useCreateDashboard(
  workspaceId: string,
): UseMutationResult<DashboardDetail, Error, { name: string }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body) => api<DashboardDetail>(endpoints.dashboards(workspaceId), "POST", body),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.dashboards(workspaceId) }),
  });
}

export function useUpdateDashboard(
  workspaceId: string,
  dashboardId: string,
): UseMutationResult<DashboardDetail, Error, DashboardFilter[]> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (filters) =>
      api<DashboardDetail>(endpoints.dashboard(workspaceId, dashboardId), "PATCH", { filters }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: queryKeys.dashboard(workspaceId, dashboardId) }),
  });
}

function useInvalidateDashboard(workspaceId: string, dashboardId: string): () => Promise<void> {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: queryKeys.dashboard(workspaceId, dashboardId) });
}

export function useCreatePage(
  workspaceId: string,
  dashboardId: string,
): UseMutationResult<DashboardPage, Error, { name: string }> {
  const invalidate = useInvalidateDashboard(workspaceId, dashboardId);
  return useMutation({
    mutationFn: (body) =>
      api<DashboardPage>(endpoints.pages(workspaceId, dashboardId), "POST", body),
    onSuccess: invalidate,
  });
}

export function useUpdatePage(
  workspaceId: string,
  dashboardId: string,
): UseMutationResult<DashboardPage, Error, { pageId: string; name?: string; position?: number }> {
  const invalidate = useInvalidateDashboard(workspaceId, dashboardId);
  return useMutation({
    mutationFn: ({ pageId, ...body }) =>
      api<DashboardPage>(endpoints.page(workspaceId, dashboardId, pageId), "PATCH", body),
    onSuccess: invalidate,
  });
}

export function useDuplicatePage(
  workspaceId: string,
  dashboardId: string,
): UseMutationResult<DashboardPage, Error, { pageId: string }> {
  const invalidate = useInvalidateDashboard(workspaceId, dashboardId);
  return useMutation({
    mutationFn: ({ pageId }) =>
      api<DashboardPage>(endpoints.pageDuplicate(workspaceId, dashboardId, pageId), "POST"),
    onSuccess: invalidate,
  });
}

export function useDeletePage(
  workspaceId: string,
  dashboardId: string,
): UseMutationResult<void, Error, { pageId: string }> {
  const invalidate = useInvalidateDashboard(workspaceId, dashboardId);
  return useMutation({
    mutationFn: ({ pageId }) =>
      api<void>(endpoints.page(workspaceId, dashboardId, pageId), "DELETE"),
    onSuccess: invalidate,
  });
}

export function useCreateCard(
  workspaceId: string,
  dashboardId: string,
): UseMutationResult<Card, Error, { pageId: string; body: CardCreate }> {
  const invalidate = useInvalidateDashboard(workspaceId, dashboardId);
  return useMutation({
    mutationFn: ({ pageId, body }) =>
      api<Card>(endpoints.cards(workspaceId, dashboardId, pageId), "POST", body),
    onSuccess: invalidate,
  });
}

export function useUpdateCard(
  workspaceId: string,
  dashboardId: string,
): UseMutationResult<Card, Error, { pageId: string; cardId: string; body: Partial<CardCreate> }> {
  const invalidate = useInvalidateDashboard(workspaceId, dashboardId);
  return useMutation({
    mutationFn: ({ pageId, cardId, body }) =>
      api<Card>(endpoints.card(workspaceId, dashboardId, pageId, cardId), "PATCH", body),
    onSuccess: invalidate,
  });
}

export function useMoveCard(
  workspaceId: string,
  dashboardId: string,
): UseMutationResult<Card, Error, { pageId: string; cardId: string; targetPageId: string }> {
  const invalidate = useInvalidateDashboard(workspaceId, dashboardId);
  return useMutation({
    mutationFn: ({ pageId, cardId, targetPageId }) =>
      api<Card>(endpoints.cardMove(workspaceId, dashboardId, pageId, cardId), "POST", {
        page_id: targetPageId,
      }),
    onSuccess: invalidate,
  });
}

export function useDeleteCard(
  workspaceId: string,
  dashboardId: string,
): UseMutationResult<void, Error, { pageId: string; cardId: string }> {
  const invalidate = useInvalidateDashboard(workspaceId, dashboardId);
  return useMutation({
    mutationFn: ({ pageId, cardId }) =>
      api<void>(endpoints.card(workspaceId, dashboardId, pageId, cardId), "DELETE"),
    onSuccess: invalidate,
  });
}

export function useSaveLayout(
  workspaceId: string,
  dashboardId: string,
): UseMutationResult<
  DashboardPage,
  Error,
  { pageId: string; items: { card_id: string; layout: CardLayout }[] }
> {
  const client = useQueryClient();
  const invalidate = useInvalidateDashboard(workspaceId, dashboardId);
  return useMutation({
    onMutate: ({ pageId, items }) => {
      const key = queryKeys.dashboard(workspaceId, dashboardId);
      const placed = new Map(items.map((item) => [item.card_id, item.layout]));
      client.setQueryData<DashboardDetail>(key, (current) =>
        current === undefined
          ? current
          : {
              ...current,
              pages: current.pages.map((page) =>
                page.id !== pageId
                  ? page
                  : {
                      ...page,
                      cards: page.cards.map((card) => ({
                        ...card,
                        layout: placed.get(card.id) ?? card.layout,
                      })),
                    },
              ),
            },
      );
    },
    mutationFn: ({ pageId, items }) =>
      api<DashboardPage>(endpoints.pageLayout(workspaceId, dashboardId, pageId), "PUT", {
        items,
      }),
    onSuccess: invalidate,
  });
}
