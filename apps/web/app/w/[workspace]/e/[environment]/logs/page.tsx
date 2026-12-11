"use client";

import type { ReactNode } from "react";

import { LogsView } from "@/components/logs/logs-view";
import { useRouteIds } from "@/lib/routes";

export default function Page(): ReactNode {
  const ids = useRouteIds();
  return <LogsView {...ids} />;
}
