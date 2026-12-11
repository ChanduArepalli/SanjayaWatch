"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import { ResultTable } from "@/components/results/result-table";
import { RowDetailModal } from "@/components/results/row-detail-modal";
import type { Cell, ResultColumn, Visualisation } from "@/lib/api/types";
import { toChartData, toStat } from "@/lib/charts/shape";
import { containerClass } from "@/lib/table/conditional";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n/en";

/** Context needed to run a row's click-through detail query. */
export type DetailContext = { workspaceId: string; environmentId: string; sourceId: string | null };

import { CartesianChart } from "./cartesian-chart";
import { PieChart } from "./pie-chart";
import { StatFigure } from "./stat-figure";

/** Draws a query result the way its visualisation settings say. `showTable` flips any chart to
 *  the table view. */
export function ResultView({
  columns,
  rows,
  visualisation,
  showTable,
  label,
  detail,
  onReorder,
}: {
  columns: ResultColumn[];
  rows: Cell[][];
  visualisation: Visualisation;
  showTable: boolean;
  label: string;
  detail?: DetailContext;
  onReorder?: (order: string[]) => void;
}): ReactNode {
  const chart = useMemo(
    () => toChartData(columns, rows, visualisation),
    [columns, rows, visualisation],
  );
  const [detailRow, setDetailRow] = useState<Record<string, Cell> | null>(null);

  const rowDetail = visualisation.row_detail;
  const detailActive = Boolean(detail && rowDetail?.enabled && (rowDetail?.query ?? "").trim());
  const rules = visualisation.conditional_rules ?? [];
  const containerBg = containerClass(columns, rows, rules);

  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{t.results.empty}</p>;
  }
  if (showTable || visualisation.type === "table") {
    return (
      <>
        <ResultTable
          columns={columns}
          rows={rows}
          columnGroups={visualisation.column_groups ?? []}
          compositeColumns={visualisation.composite_columns ?? []}
          stackLabels={visualisation.stack_labels ?? true}
          imageColumns={visualisation.image_columns ?? []}
          badgeColumns={visualisation.badge_columns ?? []}
          copyColumns={visualisation.copy_columns ?? []}
          conditionalRules={rules}
          columnOrder={visualisation.column_order ?? []}
          {...(onReorder ? { onReorder } : {})}
          {...(detailActive ? { onRowOpen: setDetailRow } : {})}
        />
        {detailActive && detail && rowDetail ? (
          <RowDetailModal
            open={detailRow !== null}
            onClose={() => setDetailRow(null)}
            config={rowDetail}
            values={detailRow}
            workspaceId={detail.workspaceId}
            environmentId={detail.environmentId}
            sourceId={detail.sourceId}
          />
        ) : null}
      </>
    );
  }
  if (visualisation.type === "stat") {
    const stat = toStat(columns, rows, visualisation);
    return stat === null ? (
      <p className="py-6 text-center text-sm text-muted-foreground">{t.results.noChart}</p>
    ) : (
      <div className={cn("flex h-full min-h-0 items-center justify-center rounded-2xl", containerBg)}>
        <StatFigure {...stat} unit={visualisation.unit} decimals={visualisation.decimals} />
      </div>
    );
  }
  if (chart === null) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-2">
        <p className="text-sm text-muted-foreground">{t.results.noChart}</p>
        <ResultTable
          columns={columns}
          rows={rows}
          columnGroups={visualisation.column_groups ?? []}
          compositeColumns={visualisation.composite_columns ?? []}
          stackLabels={visualisation.stack_labels ?? true}
          imageColumns={visualisation.image_columns ?? []}
          badgeColumns={visualisation.badge_columns ?? []}
          copyColumns={visualisation.copy_columns ?? []}
          conditionalRules={rules}
          columnOrder={visualisation.column_order ?? []}
        />
      </div>
    );
  }
  if (visualisation.type === "pie") {
    return (
      <div className={cn("h-full min-h-0 rounded-2xl", containerBg)}>
        <PieChart
          data={chart}
          unit={visualisation.unit}
          decimals={visualisation.decimals}
          label={label}
        />
      </div>
    );
  }
  return (
    <div className={cn("h-full min-h-0 rounded-2xl", containerBg)}>
    <CartesianChart
      data={chart}
      kind={visualisation.type}
      stacked={visualisation.stacked ?? false}
      unit={visualisation.unit}
      decimals={visualisation.decimals}
      label={label}
    />
    </div>
  );
}
