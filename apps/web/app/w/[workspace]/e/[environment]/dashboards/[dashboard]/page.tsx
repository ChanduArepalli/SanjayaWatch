"use client";

import { useParams } from "next/navigation";
import type { ReactNode } from "react";

import { DashboardView } from "@/components/dashboards/dashboard-view";
import { useRouteIds } from "@/lib/routes";

export default function Page(): ReactNode {
  const ids = useRouteIds();
  const { dashboard } = useParams<{ dashboard: string }>();
  return <DashboardView key={`${ids.environmentId}-${dashboard}`} {...ids} dashboardId={dashboard} />;
}
