"use client";

import type { ReactNode } from "react";

import { ConnectionsView } from "@/components/connections/connections-view";
import { useRouteIds } from "@/lib/routes";

export default function Page(): ReactNode {
  const ids = useRouteIds();
  return <ConnectionsView {...ids} />;
}
