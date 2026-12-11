"use client";

import { useParams } from "next/navigation";

/** App URLs. The workspace and environment are in every path, so a link opens the same view
 *  in the same environment for whoever follows it. */

const base = (workspaceId: string, environmentId: string): string =>
  `/w/${workspaceId}/e/${environmentId}`;

export const routes = {
  home: (): string => "/",
  workspace: (workspaceId: string): string => `/w/${workspaceId}`,
  dashboards: (w: string, e: string): string => `${base(w, e)}/dashboards`,
  dashboard: (w: string, e: string, dashboardId: string): string =>
    `${base(w, e)}/dashboards/${dashboardId}`,
  questions: (w: string, e: string): string => `${base(w, e)}/questions`,
  newQuestion: (w: string, e: string): string => `${base(w, e)}/questions/new`,
  question: (w: string, e: string, questionId: string): string =>
    `${base(w, e)}/questions/${questionId}`,
  connections: (w: string, e: string): string => `${base(w, e)}/connections`,
  guide: (w: string, e: string): string => `${base(w, e)}/guide`,
  logs: (w: string, e: string): string => `${base(w, e)}/logs`,
};

/** Replace the environment in the current path, keeping the rest. */
export function switchEnvironmentPath(pathname: string, environmentId: string): string {
  return pathname.replace(/^(\/w\/[^/]+\/e\/)[^/]+/, `$1${environmentId}`);
}

export type RouteIds = { workspaceId: string; environmentId: string };

export function useRouteIds(): RouteIds {
  const params = useParams<{ workspace: string; environment: string }>();
  return { workspaceId: params.workspace, environmentId: params.environment };
}
