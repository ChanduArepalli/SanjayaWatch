/** Query keys in one place, so invalidation after a change is exact. */

export const queryKeys = {
  workspaces: ["workspaces"] as const,
  environments: (workspaceId: string) => ["workspaces", workspaceId, "environments"] as const,
  sources: (workspaceId: string) => ["workspaces", workspaceId, "sources"] as const,
  connections: (workspaceId: string, environmentId: string) =>
    ["workspaces", workspaceId, "environments", environmentId, "connections"] as const,
  schema: (workspaceId: string, environmentId: string, sourceId: string) =>
    ["workspaces", workspaceId, "environments", environmentId, "schema", sourceId] as const,
  questions: (workspaceId: string) => ["workspaces", workspaceId, "questions"] as const,
  snippets: (workspaceId: string) => ["workspaces", workspaceId, "snippets"] as const,
  question: (workspaceId: string, questionId: string) =>
    ["workspaces", workspaceId, "questions", questionId] as const,
  questionRun: (workspaceId: string, environmentId: string, questionId: string) =>
    ["workspaces", workspaceId, "environments", environmentId, "runs", questionId] as const,
  dashboards: (workspaceId: string) => ["workspaces", workspaceId, "dashboards"] as const,
  dashboard: (workspaceId: string, dashboardId: string) =>
    ["workspaces", workspaceId, "dashboards", dashboardId] as const,
};
