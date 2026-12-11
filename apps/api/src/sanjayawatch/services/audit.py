"""Write audit events. Callers commit."""

from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.core.actor import current_actor
from sanjayawatch.models import AuditEvent
from sanjayawatch.models.base import BaseTable


def record(
    session: AsyncSession,
    *,
    action: str,
    target: BaseTable,
    workspace_id: int | None,
    detail: dict[str, str] | None = None,
) -> None:
    session.add(
        AuditEvent(
            workspace_id=workspace_id,
            actor=current_actor(),
            action=action,
            target_kind=type(target).__name__,
            target_public_id=target.public_id,
            detail=detail or {},
        )
    )
