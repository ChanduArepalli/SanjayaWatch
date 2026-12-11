"use client";

import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { LineLoader } from "@/components/feedback/line-loader";
import { EmptyState, Problem, errorText } from "@/components/feedback/problem";
import { LiveProvider, useLive } from "@/components/queries/refresh";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { DownloadIcon, PauseIcon, PlayIcon, PlusIcon, RefreshIcon } from "@/components/ui/icons";
import type { Card as CardModel, CardCreate, Question } from "@/lib/api/types";
import { WIDTHS, moveBefore, nextSlot, readingOrder, reflow } from "@/lib/dashboards/layout";
import {
  useCreateCard,
  useCreatePage,
  useDashboard,
  useDeleteCard,
  useDeletePage,
  useDuplicatePage,
  useMoveCard,
  useSaveLayout,
  useUpdateCard,
  useUpdateDashboard,
  useUpdatePage,
} from "@/lib/queries/dashboards";
import { Menu } from "@/components/ui/menu";
import type { MenuItem } from "@/components/ui/menu";
import { FilterBar } from "./filter-bar";
import { filterValues } from "@/lib/dashboards/filters";
import type { FilterState } from "@/lib/dashboards/filters";
import { useQuestions } from "@/lib/queries/questions";
import { endpoints } from "@/lib/api/endpoints";
import { downloadBundle } from "@/lib/transfer";
import { routes } from "@/lib/routes";

import { AddCardDialog } from "./add-card-dialog";
import { GRID_CLASS, HeadingCard, QuestionCard, TextCard } from "./dashboard-card";

function LiveToggle(): ReactNode {
  const { live, setLive } = useLive();
  return (
    <Button size="sm" onClick={() => setLive(!live)} aria-pressed={!live}>
      {live ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
      {live ? "Pause live" : "Resume live"}
    </Button>
  );
}

function sizeFor(
  type: Question["visualisation"]["type"] | "text" | "heading",
): { w: number; h: number } {
  if (type === "heading") return { w: WIDTHS.full, h: 1 }; // a thin, full-width section divider
  if (type === "stat") return { w: WIDTHS.quarter, h: 2 }; // a single number — compact by default
  if (type === "text") return { w: WIDTHS.third, h: 3 };
  if (type === "table") return { w: WIDTHS.full, h: 5 };
  return { w: WIDTHS.half, h: 5 };
}

function DashboardBody({
  workspaceId,
  environmentId,
  dashboardId,
}: {
  workspaceId: string;
  environmentId: string;
  dashboardId: string;
}): ReactNode {
  const client = useQueryClient();
  const dashboard = useDashboard(workspaceId, dashboardId);
  const questions = useQuestions(workspaceId);
  const createCard = useCreateCard(workspaceId, dashboardId);
  const deleteCard = useDeleteCard(workspaceId, dashboardId);
  const updateCard = useUpdateCard(workspaceId, dashboardId);
  const moveCard = useMoveCard(workspaceId, dashboardId);
  const saveLayout = useSaveLayout(workspaceId, dashboardId);
  const createPage = useCreatePage(workspaceId, dashboardId);
  const updatePage = useUpdatePage(workspaceId, dashboardId);
  const duplicatePage = useDuplicatePage(workspaceId, dashboardId);
  const deletePage = useDeletePage(workspaceId, dashboardId);
  const updateDashboard = useUpdateDashboard(workspaceId, dashboardId);
  const [pageId, setPageId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newPage, setNewPage] = useState<string | null>(null);
  const [renamePage, setRenamePage] = useState<{ id: string; name: string } | null>(null);
  const [deletePageId, setDeletePageId] = useState<string | null>(null);
  const [filterStates, setFilterStates] = useState<Record<string, FilterState>>({});

  if (dashboard.isPending) return <LineLoader label="Loading dashboard…" />;
  if (dashboard.isError) return <Problem error={dashboard.error} />;

  const pages = dashboard.data.pages;
  const page = pages.find((p) => p.id === pageId) ?? pages[0];
  if (page === undefined) return null;
  const byId = new Map((questions.data ?? []).map((q) => [q.id, q]));
  const cards = readingOrder(page.cards);
  const filters = dashboard.data.filters ?? [];
  const values = filterValues(filters, filterStates);

  const persist = (items: { id: string; layout: CardModel["layout"] }[]): void => {
    saveLayout.mutate(
      { pageId: page.id, items: items.map((item) => ({ card_id: item.id, layout: item.layout })) },
      { onError: (error) => toast.error(errorText(error).title) },
    );
  };

  const onAdd = (
    card: Omit<CardCreate, "layout">,
    type: Question["visualisation"]["type"] | "text" | "heading",
  ): void => {
    const { w, h } = sizeFor(type);
    createCard.mutate(
      { pageId: page.id, body: { ...card, layout: nextSlot(cards, w, h) } },
      {
        onSuccess: () => setAdding(false),
        onError: (error) => toast.error(errorText(error).title),
      },
    );
  };

  const refreshAll = (): void => {
    void client.invalidateQueries({
      queryKey: ["workspaces", workspaceId, "environments", environmentId, "runs"],
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-xl font-semibold">{dashboard.data.name}</h1>
        <nav aria-label="Pages" className="flex flex-wrap items-center gap-1">
          {pages.map((p, i) => {
            const active = p.id === page.id;
            const swap = (j: number): void => {
              const other = pages[j];
              if (other === undefined) return;
              updatePage.mutate({ pageId: p.id, position: other.position });
              updatePage.mutate({ pageId: other.id, position: p.position });
            };
            const items: MenuItem[] = [
              { kind: "item", label: "Rename page", onSelect: () => setRenamePage({ id: p.id, name: p.name }) },
              { kind: "item", label: "Duplicate page", onSelect: () => duplicatePage.mutate({ pageId: p.id }) },
              ...(i > 0 ? [{ kind: "item" as const, label: "Move left", onSelect: () => swap(i - 1) }] : []),
              ...(i < pages.length - 1
                ? [{ kind: "item" as const, label: "Move right", onSelect: () => swap(i + 1) }]
                : []),
              ...(pages.length > 1
                ? ([
                    { kind: "separator" },
                    { kind: "item", label: "Delete page", danger: true, onSelect: () => setDeletePageId(p.id) },
                  ] as MenuItem[])
                : []),
            ];
            return (
              <div
                key={p.id}
                className={`flex items-center rounded-full text-sm ${active ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted"}`}
              >
                <button
                  type="button"
                  onClick={() => setPageId(p.id)}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-full py-1 pl-3 ${active ? "pr-1" : "pr-3"}`}
                >
                  {p.name}
                </button>
                {active ? <Menu label={`Page options for ${p.name}`} items={items} /> : null}
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => setNewPage("")}
            className="rounded-full px-2 py-1 text-sm text-muted-foreground hover:bg-muted"
            aria-label="Add page"
          >
            <PlusIcon size={14} />
          </button>
        </nav>
        <div className="ml-auto flex flex-wrap gap-2">
          <LiveToggle />
          <Button size="sm" onClick={refreshAll}>
            <RefreshIcon size={14} /> Refresh all
          </Button>
          <Button
            size="sm"
            onClick={() => void downloadBundle(endpoints.dashboardExport(workspaceId, dashboardId), dashboard.data.name)}
          >
            <DownloadIcon size={14} /> Export
          </Button>
          <Button size="sm" variant="primary" onClick={() => setAdding(true)}>
            <PlusIcon size={14} /> Add card
          </Button>
        </div>
      </div>

      <FilterBar
        filters={filters}
        states={filterStates}
        onState={(id, next) => setFilterStates((prev) => ({ ...prev, [id]: next }))}
        onSaveFilters={(next) =>
          updateDashboard.mutate(next, { onError: (error) => toast.error(errorText(error).title) })
        }
        saving={updateDashboard.isPending}
      />

      {cards.length === 0 ? (
        <EmptyState
          title="This page is empty"
          body="Add a saved query to see it as a live chart or table. Each card refreshes on its query's timer."
          action={
            <div className="flex gap-2">
              <Button variant="primary" onClick={() => setAdding(true)}>
                Add card
              </Button>
              <Link href={routes.newQuestion(workspaceId, environmentId)}>
                <Button>Write a query</Button>
              </Link>
            </div>
          }
        />
      ) : (
        <div className={GRID_CLASS}>
          {cards.map((card) => {
            const props = {
              workspaceId,
              environmentId,
              card,
              filterValues: values,
              question: card.question_id === null ? undefined : byId.get(card.question_id),
              onResize: (layout: CardModel["layout"]) =>
                persist(reflow(cards.map((c) => (c.id === card.id ? { ...c, layout } : c)))),
              onRemove: () =>
                deleteCard.mutate(
                  { pageId: page.id, cardId: card.id },
                  { onError: (error) => toast.error(errorText(error).title) },
                ),
              onRename: (title: string) =>
                updateCard.mutate(
                  { pageId: page.id, cardId: card.id, body: { title: title.trim() || null } },
                  { onError: (error) => toast.error(errorText(error).title) },
                ),
              onDropCard: (draggedId: string) => persist(moveBefore(cards, draggedId, card.id)),
              moveItems:
                pages.length > 1
                  ? ([
                      { kind: "separator" },
                      { kind: "label", label: "Move to page" },
                      ...pages
                        .filter((p) => p.id !== page.id)
                        .map((p) => ({
                          kind: "item" as const,
                          label: p.name,
                          onSelect: () =>
                            moveCard.mutate(
                              { pageId: page.id, cardId: card.id, targetPageId: p.id },
                              { onError: (error) => toast.error(errorText(error).title) },
                            ),
                        })),
                    ] satisfies MenuItem[])
                  : undefined,
            };
            return card.kind === "question" ? (
              <QuestionCard key={card.id} {...props} />
            ) : card.kind === "heading" ? (
              <HeadingCard key={card.id} {...props} />
            ) : (
              <TextCard key={card.id} {...props} />
            );
          })}
        </div>
      )}

      <AddCardDialog
        open={adding}
        onClose={() => setAdding(false)}
        questions={questions.data ?? []}
        workspaceId={workspaceId}
        environmentId={environmentId}
        onAdd={onAdd}
        busy={createCard.isPending}
      />
      <Dialog open={newPage !== null} onClose={() => setNewPage(null)} title="Add a page">
        <Field label="Page name">
          <Input value={newPage ?? ""} onChange={(e) => setNewPage(e.target.value)} placeholder="Errors" />
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setNewPage(null)}>Cancel</Button>
          <Button
            variant="primary"
            disabled={(newPage ?? "").trim() === ""}
            onClick={() =>
              createPage.mutate(
                { name: (newPage ?? "").trim() },
                {
                  onSuccess: (created) => {
                    setPageId(created.id);
                    setNewPage(null);
                  },
                  onError: (error) => toast.error(errorText(error).title),
                },
              )
            }
          >
            Add page
          </Button>
        </div>
      </Dialog>
      <Dialog open={renamePage !== null} onClose={() => setRenamePage(null)} title="Rename page">
        <Field label="Page name">
          <Input
            value={renamePage?.name ?? ""}
            onChange={(e) =>
              setRenamePage((cur) => (cur === null ? cur : { ...cur, name: e.target.value }))
            }
            placeholder="Page name"
            autoFocus
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setRenamePage(null)}>Cancel</Button>
          <Button
            variant="primary"
            disabled={(renamePage?.name ?? "").trim() === ""}
            onClick={() => {
              if (renamePage === null) return;
              updatePage.mutate(
                { pageId: renamePage.id, name: renamePage.name.trim() },
                {
                  onSuccess: () => setRenamePage(null),
                  onError: (error) => toast.error(errorText(error).title),
                },
              );
            }}
          >
            Save
          </Button>
        </div>
      </Dialog>
      <Dialog open={deletePageId !== null} onClose={() => setDeletePageId(null)} title="Delete page?">
        <p className="text-sm text-muted-foreground">
          This removes the page and every card on it. This can&apos;t be undone.
        </p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setDeletePageId(null)}>Cancel</Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (deletePageId === null) return;
              deletePage.mutate(
                { pageId: deletePageId },
                {
                  onSuccess: () => {
                    if (pageId === deletePageId) setPageId(null);
                    setDeletePageId(null);
                  },
                  onError: (error) => toast.error(errorText(error).title),
                },
              );
            }}
          >
            Delete page
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export function DashboardView(props: {
  workspaceId: string;
  environmentId: string;
  dashboardId: string;
}): ReactNode {
  return (
    <LiveProvider>
      <DashboardBody {...props} />
    </LiveProvider>
  );
}
