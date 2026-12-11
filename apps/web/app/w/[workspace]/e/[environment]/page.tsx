"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { ReactNode } from "react";

import { routes, useRouteIds } from "@/lib/routes";

export default function Page(): ReactNode {
  const { workspaceId, environmentId } = useRouteIds();
  const router = useRouter();
  useEffect(() => {
    router.replace(routes.dashboards(workspaceId, environmentId));
  }, [router, workspaceId, environmentId]);
  return null;
}
