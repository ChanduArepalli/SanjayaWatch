"use client";

import type { ReactNode } from "react";

import { QueryEditor } from "@/components/queries/query-editor";
import { useRouteIds } from "@/lib/routes";

export default function Page(): ReactNode {
  const ids = useRouteIds();
  return <QueryEditor key={ids.environmentId} {...ids} question={null} />;
}
