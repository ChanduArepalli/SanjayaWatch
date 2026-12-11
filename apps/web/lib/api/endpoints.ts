/** Every API path the web app calls. No URL is written anywhere else. */

const workspace = (workspaceId: string): string => `/workspaces/${workspaceId}`;
const environment = (workspaceId: string, environmentId: string): string =>
  `${workspace(workspaceId)}/environments/${environmentId}`;

export const endpoints = {
  workspaces: (): string => "/workspaces",
  workspace,
  environments: (workspaceId: string): string => `${workspace(workspaceId)}/environments`,
  environment,
  sources: (workspaceId: string): string => `${workspace(workspaceId)}/sources`,
  source: (workspaceId: string, sourceId: string): string =>
    `${workspace(workspaceId)}/sources/${sourceId}`,
  connections: (workspaceId: string, environmentId: string): string =>
    `${environment(workspaceId, environmentId)}/connections`,
  connection: (workspaceId: string, environmentId: string, sourceId: string): string =>
    `${environment(workspaceId, environmentId)}/connections/${sourceId}`,
  connectionTest: (workspaceId: string, environmentId: string, sourceId: string): string =>
    `${environment(workspaceId, environmentId)}/connections/${sourceId}/test`,
  connectionPrimary: (workspaceId: string, environmentId: string, sourceId: string): string =>
    `${environment(workspaceId, environmentId)}/connections/${sourceId}/primary`,
  connectionSchema: (workspaceId: string, environmentId: string, sourceId: string): string =>
    `${environment(workspaceId, environmentId)}/connections/${sourceId}/schema`,
  queries: (workspaceId: string, environmentId: string): string =>
    `${environment(workspaceId, environmentId)}/queries`,
  questions: (workspaceId: string): string => `${workspace(workspaceId)}/questions`,
  question: (workspaceId: string, questionId: string): string =>
    `${workspace(workspaceId)}/questions/${questionId}`,
  questionRun: (workspaceId: string, environmentId: string, questionId: string): string =>
    `${environment(workspaceId, environmentId)}/questions/${questionId}/run`,
  questionExport: (workspaceId: string, questionId: string): string =>
    `${workspace(workspaceId)}/questions/${questionId}/export`,
  questionsImport: (workspaceId: string): string => `${workspace(workspaceId)}/questions/import`,
  workspaceExport: (workspaceId: string): string => `${workspace(workspaceId)}/export`,
  workspaceImport: (workspaceId: string): string => `${workspace(workspaceId)}/import`,
  dashboardExport: (workspaceId: string, dashboardId: string): string =>
    `${workspace(workspaceId)}/dashboards/${dashboardId}/export`,
  dashboardsImport: (workspaceId: string): string => `${workspace(workspaceId)}/dashboards/import`,
  dashboards: (workspaceId: string): string => `${workspace(workspaceId)}/dashboards`,
  dashboard: (workspaceId: string, dashboardId: string): string =>
    `${workspace(workspaceId)}/dashboards/${dashboardId}`,
  pages: (workspaceId: string, dashboardId: string): string =>
    `${workspace(workspaceId)}/dashboards/${dashboardId}/pages`,
  page: (workspaceId: string, dashboardId: string, pageId: string): string =>
    `${workspace(workspaceId)}/dashboards/${dashboardId}/pages/${pageId}`,
  pageLayout: (workspaceId: string, dashboardId: string, pageId: string): string =>
    `${workspace(workspaceId)}/dashboards/${dashboardId}/pages/${pageId}/layout`,
  pageDuplicate: (workspaceId: string, dashboardId: string, pageId: string): string =>
    `${workspace(workspaceId)}/dashboards/${dashboardId}/pages/${pageId}/duplicate`,
  snippets: (workspaceId: string): string => `${workspace(workspaceId)}/snippets`,
  snippet: (workspaceId: string, snippetId: string): string =>
    `${workspace(workspaceId)}/snippets/${snippetId}`,
  cards: (workspaceId: string, dashboardId: string, pageId: string): string =>
    `${workspace(workspaceId)}/dashboards/${dashboardId}/pages/${pageId}/cards`,
  card: (workspaceId: string, dashboardId: string, pageId: string, cardId: string): string =>
    `${workspace(workspaceId)}/dashboards/${dashboardId}/pages/${pageId}/cards/${cardId}`,
  cardMove: (
    workspaceId: string,
    dashboardId: string,
    pageId: string,
    cardId: string,
  ): string =>
    `${workspace(workspaceId)}/dashboards/${dashboardId}/pages/${pageId}/cards/${cardId}/move`,
  // Log streams (workspace-scoped; uploads are not per-environment).
  logSources: (workspaceId: string): string => `${workspace(workspaceId)}/log-sources`,
  logSource: (workspaceId: string, sourceId: string): string =>
    `${workspace(workspaceId)}/log-sources/${sourceId}`,
  logSourceUpload: (workspaceId: string, sourceId: string): string =>
    `${workspace(workspaceId)}/log-sources/${sourceId}/upload`,
  logSourceDatasets: (workspaceId: string, sourceId: string): string =>
    `${workspace(workspaceId)}/log-sources/${sourceId}/datasets`,
  logDatasetQuery: (workspaceId: string, datasetId: string): string =>
    `${workspace(workspaceId)}/log-datasets/${datasetId}/query`,
} as const;
