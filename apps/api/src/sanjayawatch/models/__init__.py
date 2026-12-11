"""SQLModel tables — one file per aggregate. Importing this package registers every table."""

from sanjayawatch.models.audit import AuditEvent
from sanjayawatch.models.connections import Connection, QueryRun, Source
from sanjayawatch.models.dashboards import Card, Dashboard, DashboardPage, Question
from sanjayawatch.models.log_streams import LogDataset, LogSource
from sanjayawatch.models.snippets import Snippet
from sanjayawatch.models.workspaces import Environment, Workspace

__all__ = [
    "AuditEvent",
    "Card",
    "Connection",
    "Dashboard",
    "DashboardPage",
    "Environment",
    "LogDataset",
    "LogSource",
    "QueryRun",
    "Question",
    "Snippet",
    "Source",
    "Workspace",
]
