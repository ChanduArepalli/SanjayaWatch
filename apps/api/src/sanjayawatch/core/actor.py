"""Who is acting. Authentication is deferred (ADR-0003), so today it is always the local operator.

When the auth module arrives, `bind_actor` resolves the signed-in user instead.
"""

from contextvars import ContextVar

LOCAL_OPERATOR = "local-operator"
_current_actor: ContextVar[str] = ContextVar("current_actor", default=LOCAL_OPERATOR)


def current_actor() -> str:
    return _current_actor.get()


async def bind_actor() -> None:
    _current_actor.set(LOCAL_OPERATOR)
