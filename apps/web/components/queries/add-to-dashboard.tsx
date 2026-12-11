"use client";

import Link from "next/link";
import { useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { errorText } from "@/components/feedback/problem";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { endpoints } from "@/lib/api/endpoints";
import { api } from "@/lib/api/fetcher";
import type { Card, DashboardDetail, VisualisationType } from "@/lib/api/types";
import { WIDTHS, nextSlot } from "@/lib/dashboards/layout";
import { useDashboards } from "@/lib/queries/dashboards";
import { routes } from "@/lib/routes";
import { useQueryClient } from "@tanstack/react-query";

const NEW = "__new__";

function defaultSize(type: VisualisationType): { w: number; h: number } {
  if (type === "stat") return { w: WIDTHS.third, h: 3 };
  if (type === "table") return { w: WIDTHS.full, h: 5 };
  return { w: WIDTHS.half, h: 5 };
}

/** Put a saved question on a dashboard page, at the end of the page's flow. */
export function AddToDashboard({
  workspaceId,
  environmentId,
  questionId,
  chartType,
  open,
  onClose,
}: {
  workspaceId: string;
  environmentId: string;
  questionId: string;
  chartType: VisualisationType;
  open: boolean;
  onClose: () => void;
}): ReactNode {
  const dashboards = useDashboards(workspaceId);
  const client = useQueryClient();
  const [choice, setChoice] = useState<string>("");
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = choice !== "" ? choice : (dashboards.data?.[0]?.id ?? NEW);

  const add = async (): Promise<void> => {
    setBusy(true);
    try {
      const detail =
        selected === NEW
          ? await api<DashboardDetail>(endpoints.dashboards(workspaceId), "POST", {
              name: newName.trim() || "My dashboard",
            })
          : await api<DashboardDetail>(endpoints.dashboard(workspaceId, selected));
      const page = detail.pages[0];
      if (page === undefined) throw new Error("This dashboard has no page.");
      const { w, h } = defaultSize(chartType);
      const layout = nextSlot(page.cards, w, h);
      await api<Card>(endpoints.cards(workspaceId, detail.id, page.id), "POST", {
        question_id: questionId,
        layout,
      });
      await client.invalidateQueries({ queryKey: ["workspaces", workspaceId, "dashboards"] });
      toast.success(`Added to ${detail.name}`, {
        action: {
          label: "Open",
          onClick: () => {
            window.location.href = routes.dashboard(workspaceId, environmentId, detail.id);
          },
        },
      });
      onClose();
    } catch (error) {
      toast.error(errorText(error).title);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Add to dashboard">
      <Field label="Dashboard">
        <Select value={selected} onChange={(e) => setChoice(e.target.value)}>
          {(dashboards.data ?? []).map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
          <option value={NEW}>New dashboard…</option>
        </Select>
      </Field>
      {selected === NEW ? (
        <Field label="Name of the new dashboard">
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="My dashboard" />
        </Field>
      ) : null}
      <div className="flex justify-between gap-2">
        <Link
          href={routes.dashboards(workspaceId, environmentId)}
          className="self-center text-xs text-muted-foreground underline-offset-2 hover:underline"
        >
          Manage dashboards
        </Link>
        <div className="flex gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => void add()} disabled={busy}>
            {busy ? "Adding…" : "Add"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
