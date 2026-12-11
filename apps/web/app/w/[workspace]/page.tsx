"use client";

import { useParams } from "next/navigation";
import type { ReactNode } from "react";

import { WorkspaceRedirect } from "@/components/shell/home";

export default function Page(): ReactNode {
  const { workspace } = useParams<{ workspace: string }>();
  return <WorkspaceRedirect workspaceId={workspace} />;
}
