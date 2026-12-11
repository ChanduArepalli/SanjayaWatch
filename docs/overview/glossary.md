# Glossary

| Term | Meaning | Code name |
|---|---|---|
| Workspace | One monitored product or system; the top-level container. | `Workspace` |
| Environment | A deployment of that product (prod, staging, …), defined per workspace. | `Environment` |
| Protected environment | An environment with stricter limits and confirmations, normally prod. | `is_protected` |
| Source | A named slot (`main-db`, `edge-nginx`) that dashboards and alerts refer to. | `Source` |
| Connection | The real endpoint and credentials a source resolves to in one environment. | `Connection` |
| Primary | The default database source of an environment. | `is_primary` |
| Question | A saved query (SQL, PromQL, log or uptime) with its visualisation settings. | `Question` |
| Card | A question, text or stat placed on a dashboard page. | `Card` |
| Bundle | An exported dashboard file. | `DashboardBundle` |
| Detection | A rule that turns log, metric or audit activity into a security event. | `DetectionRule` |
