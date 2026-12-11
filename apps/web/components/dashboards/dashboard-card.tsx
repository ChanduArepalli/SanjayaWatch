"use client";

import Link from "next/link";
import { useState } from "react";
import type { DragEvent, ReactNode } from "react";

import { ResultView } from "@/components/charts/visualisation";
import { Problem } from "@/components/feedback/problem";
import { useLive, RefreshStatus } from "@/components/queries/refresh";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { DragIcon } from "@/components/ui/icons";
import { Menu } from "@/components/ui/menu";
import type { MenuItem } from "@/components/ui/menu";
import type { Card as CardModel, Question } from "@/lib/api/types";
import { MAX_HEIGHT, MIN_HEIGHT, WIDTHS } from "@/lib/dashboards/layout";
import { useQuestionRun } from "@/lib/queries/questions";
import { mapForCard } from "@/lib/dashboards/filters";
import { renderMarkdown } from "@/lib/markdown/mini";
import { routes } from "@/lib/routes";

const ROW_PX = 64;
const GAP_PX = 16;

export function gridStyle(layout: CardModel["layout"]): Record<string, string> {
  return {
    "--col": `${layout.x + 1} / span ${layout.w}`,
    "--row": `${layout.y + 1} / span ${layout.h}`,
    "--h": `${layout.h * ROW_PX + (layout.h - 1) * GAP_PX}px`,
  };
}

export const GRID_CLASS =
  "grid grid-cols-1 gap-4 md:grid-cols-12 md:auto-rows-[64px]";

type Props = {
  workspaceId: string;
  environmentId: string;
  card: CardModel;
  question: Question | undefined;
  filterValues?: Record<string, string | number>;
  onResize: (layout: CardModel["layout"]) => void;
  onRemove: () => void;
  onRename?: (title: string) => void;
  onDropCard: (draggedId: string) => void;
  /** "Move to page…" menu entries, injected by the dashboard view (absent when there is one page). */
  moveItems?: MenuItem[] | undefined;
};

/** Small dialog to rename a card. An empty value clears the custom title (falls back to the
 *  query's own name). */
function RenameDialog({
  open,
  onClose,
  current,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  current: string;
  onSave: (title: string) => void;
}): ReactNode {
  const [value, setValue] = useState(current);
  const [wasOpen, setWasOpen] = useState(false);
  if (open && !wasOpen) {
    setValue(current);
    setWasOpen(true);
  }
  if (!open && wasOpen) setWasOpen(false);
  return (
    <Dialog open={open} onClose={onClose} title="Rename card">
      <div className="flex flex-col gap-3 p-4">
        <Field label="Card title" hint="Leave empty to use the query's own name.">
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Card title"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                onSave(value);
                onClose();
              }
            }}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => {
              onSave(value);
              onClose();
            }}
          >
            Save
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function Frame({
  card,
  title,
  actions,
  children,
  onDropCard,
  bare = false,
  titleClassName = "min-w-0 flex-1 truncate text-sm font-medium",
}: {
  card: CardModel;
  title: ReactNode;
  actions: ReactNode;
  children: ReactNode;
  onDropCard: (draggedId: string) => void;
  /** A heading/section card: no border or card background, just the title and its content. */
  bare?: boolean;
  titleClassName?: string;
}): ReactNode {
  const [over, setOver] = useState(false);
  const onDrop = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    setOver(false);
    const dragged = event.dataTransfer.getData("text/x-sanjayawatch-card");
    if (dragged !== "" && dragged !== card.id) onDropCard(dragged);
  };
  const surface = bare
    ? over
      ? "rounded-[var(--radius-card)] ring-1 ring-primary"
      : ""
    : `rounded-[var(--radius-card)] border bg-card ${over ? "border-primary" : "border-border"}`;
  return (
    <section
      style={gridStyle(card.layout)}
      className={`group/card @container flex h-[var(--h)] min-w-0 flex-col md:[grid-column:var(--col)] md:[grid-row:var(--row)] md:h-auto ${surface}`}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("text/x-sanjayawatch-card")) {
          event.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <header className={`flex items-center gap-1 pt-2.5 pb-1 ${bare ? "px-1" : "px-3"}`}>
        <span
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData("text/x-sanjayawatch-card", card.id);
            event.dataTransfer.effectAllowed = "move";
          }}
          className="-ml-1 cursor-grab rounded p-0.5 text-muted-foreground hover:bg-muted active:cursor-grabbing"
          aria-label="Drag to move"
          title="Drag onto another card to move it there"
        >
          <DragIcon size={14} />
        </span>
        <h3 className={titleClassName}>{title}</h3>
        {actions}
      </header>
      <div className={`min-h-0 flex-1 pb-3 ${bare ? "px-1" : "px-3"}`}>{children}</div>
    </section>
  );
}

function sizeItems(
  layout: CardModel["layout"],
  onResize: (layout: CardModel["layout"]) => void,
): MenuItem[] {
  return [
    { kind: "label", label: "Width" },
    ...(
      [
        ["Tiny", WIDTHS.tiny],
        ["Quarter", WIDTHS.quarter],
        ["One third", WIDTHS.third],
        ["Half", WIDTHS.half],
        ["Two thirds", WIDTHS.twoThirds],
        ["Full width", WIDTHS.full],
      ] as const
    ).map(([label, w]): MenuItem => ({
      kind: "item",
      label,
      checked: layout.w === w,
      onSelect: () => onResize({ ...layout, w }),
    })),
    { kind: "label", label: "Height" },
    ...(
      [
        ["Compact", 1],
        ["Short", 2],
        ["Medium", 4],
        ["Tall", 6],
      ] as const
    ).map(([label, h]): MenuItem => ({
      kind: "item",
      label,
      checked: layout.h === h,
      onSelect: () => onResize({ ...layout, h }),
    })),
    {
      kind: "item",
      label: "Taller (+1)",
      onSelect: () => onResize({ ...layout, h: Math.min(MAX_HEIGHT, layout.h + 1) }),
    },
    {
      kind: "item",
      label: "Shorter (−1)",
      onSelect: () => onResize({ ...layout, h: Math.max(MIN_HEIGHT, layout.h - 1) }),
    },
  ];
}

/** A saved query on the dashboard. It re-runs on the query's own refresh timer. */
export function QuestionCard(props: Props): ReactNode {
  const { workspaceId, environmentId, card, question } = props;
  const { live } = useLive();
  const [showTable, setShowTable] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const refresh = question?.refresh_seconds ?? null;
  const values = mapForCard(props.filterValues ?? {}, card.parameter_mappings ?? undefined);
  const run = useQuestionRun(workspaceId, environmentId, card.question_id ?? "", refresh, live, values);
  const visualisation = card.visualisation ?? question?.visualisation;
  const title = card.title ?? question?.name ?? "Query";

  const items: MenuItem[] = [
    { kind: "item", label: showTable ? "Show chart" : "Show table", onSelect: () => setShowTable(!showTable) },
    ...(props.onRename
      ? [{ kind: "item" as const, label: "Rename card", onSelect: () => setRenaming(true) }]
      : []),
    {
      kind: "item",
      label: "Edit query",
      onSelect: () => {
        window.location.href = routes.question(workspaceId, environmentId, card.question_id ?? "");
      },
    },
    ...(props.moveItems ?? []),
    { kind: "separator" },
    ...sizeItems(card.layout, props.onResize),
    { kind: "separator" },
    { kind: "item", label: "Remove from dashboard", danger: true, onSelect: props.onRemove },
  ];

  return (
    <Frame
      card={card}
      onDropCard={props.onDropCard}
      title={
        <Link
          href={routes.question(workspaceId, environmentId, card.question_id ?? "")}
          className="hover:underline"
        >
          {title}
        </Link>
      }
      actions={
        <>
          <RefreshStatus
            refreshSeconds={refresh}
            updatedAt={run.dataUpdatedAt}
            fetching={run.isFetching}
            live={live}
            onRefresh={() => void run.refetch()}
          />
          <Menu label={`Options for ${title}`} items={items} />
        </>
      }
    >
      {run.isError && run.data === undefined ? (
        <Problem
          error={run.error}
          compact
          action={
            <Button size="sm" onClick={() => void run.refetch()}>
              Try again
            </Button>
          }
        />
      ) : run.data === undefined || visualisation === undefined ? (
        <div className="h-full animate-pulse rounded-[var(--radius-control)] bg-muted motion-reduce:animate-none" />
      ) : (
        <div className="h-full">
          {run.isError ? (
            <p className="mb-1 text-xs text-destructive">
              Last refresh failed — showing the previous result.
            </p>
          ) : null}
          <ResultView
            columns={run.data.columns}
            rows={run.data.rows}
            visualisation={visualisation}
            showTable={showTable}
            label={`${title}: ${visualisation.type} chart`}
          />
        </div>
      )}
      {props.onRename ? (
        <RenameDialog
          open={renaming}
          onClose={() => setRenaming(false)}
          current={card.title ?? ""}
          onSave={props.onRename}
        />
      ) : null}
    </Frame>
  );
}

export function TextCard(props: Props): ReactNode {
  const { card } = props;
  const [renaming, setRenaming] = useState(false);
  return (
    <Frame
      card={card}
      onDropCard={props.onDropCard}
      title={card.title ?? "Note"}
      actions={
        <Menu
          label="Options for note"
          items={[
            ...(props.onRename
              ? [{ kind: "item" as const, label: "Rename card", onSelect: () => setRenaming(true) }]
              : []),
            ...(props.moveItems ?? []),
            ...sizeItems(card.layout, props.onResize),
            { kind: "separator" },
            { kind: "item", label: "Remove from dashboard", danger: true, onSelect: props.onRemove },
          ]}
        />
      }
    >
      <div className="h-full overflow-auto text-sm text-muted-foreground">
        {renderMarkdown(card.body ?? "")}
      </div>
      {props.onRename ? (
        <RenameDialog
          open={renaming}
          onClose={() => setRenaming(false)}
          current={card.title ?? ""}
          onSave={props.onRename}
        />
      ) : null}
    </Frame>
  );
}

/** A borderless section header — a large title with an optional subtitle — used to divide a
 *  dashboard into sections. No query, no card chrome. */
export function HeadingCard(props: Props): ReactNode {
  const { card } = props;
  const [renaming, setRenaming] = useState(false);
  return (
    <Frame
      card={card}
      bare
      onDropCard={props.onDropCard}
      title={card.title ?? "Section"}
      titleClassName="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight"
      actions={
        <div className="opacity-0 transition-opacity group-hover/card:opacity-100 focus-within:opacity-100">
          <Menu
            label="Options for heading"
            items={[
              ...(props.onRename
                ? [{ kind: "item" as const, label: "Rename heading", onSelect: () => setRenaming(true) }]
                : []),
              ...(props.moveItems ?? []),
              ...sizeItems(card.layout, props.onResize),
              { kind: "separator" },
              { kind: "item", label: "Remove from dashboard", danger: true, onSelect: props.onRemove },
            ]}
          />
        </div>
      }
    >
      {card.body != null && card.body.trim() !== "" ? (
        <p className="-mt-1 text-sm text-muted-foreground">{card.body}</p>
      ) : null}
      {props.onRename ? (
        <RenameDialog
          open={renaming}
          onClose={() => setRenaming(false)}
          current={card.title ?? ""}
          onSave={props.onRename}
        />
      ) : null}
    </Frame>
  );
}
