"use client";

import type { ReactNode } from "react";

import { DashboardList } from "@/components/dashboards/dashboard-list";
import { useRouteIds } from "@/lib/routes";

export default function Page(): ReactNode {
  const ids = useRouteIds();
  return <DashboardList {...ids} />;
}
