"""Shared cache of query results.

A saved question's result is kept for its refresh interval, so every viewer of a live dashboard is
served by one database query per interval instead of one each. Redis when configured (shared by all
API processes); otherwise a small in-memory cache per process. Concurrent misses for the same key
wait for one run instead of each querying the database (single flight, per process).
"""

import asyncio
import hashlib
import json
import time
from collections import OrderedDict
from collections.abc import Awaitable, Callable
from functools import lru_cache
from typing import Protocol

import structlog
from redis.asyncio import Redis
from redis.exceptions import RedisError

from sanjayawatch.core.settings import get_settings

log = structlog.get_logger(__name__)
PREFIX = "sanjayawatch:result:"


class Cache(Protocol):
    async def get(self, key: str) -> str | None: ...
    async def set(self, key: str, value: str, ttl_ms: int) -> None: ...


class MemoryCache:
    def __init__(self, max_entries: int = 500) -> None:
        self._items: OrderedDict[str, tuple[float, str]] = OrderedDict()
        self._max = max_entries

    async def get(self, key: str) -> str | None:
        item = self._items.get(key)
        if item is None:
            return None
        expires, value = item
        if expires < time.monotonic():
            self._items.pop(key, None)
            return None
        self._items.move_to_end(key)
        return value

    async def set(self, key: str, value: str, ttl_ms: int) -> None:
        self._items[key] = (time.monotonic() + ttl_ms / 1000, value)
        self._items.move_to_end(key)
        while len(self._items) > self._max:
            self._items.popitem(last=False)


class RedisCache:
    """Cache errors are logged and treated as a miss: a cache outage never breaks a dashboard."""

    def __init__(self, client: Redis) -> None:
        self._client = client

    async def get(self, key: str) -> str | None:
        try:
            value = await self._client.get(key)
        except (RedisError, OSError) as exc:
            log.warning("result_cache.unavailable", error=type(exc).__name__)
            return None
        return value.decode() if isinstance(value, bytes) else value

    async def set(self, key: str, value: str, ttl_ms: int) -> None:
        try:
            await self._client.set(key, value, px=ttl_ms)
        except (RedisError, OSError) as exc:
            log.warning("result_cache.unavailable", error=type(exc).__name__)


@lru_cache
def get_cache() -> Cache:
    url = get_settings().redis_url
    if url is None:
        return MemoryCache()
    return RedisCache(Redis.from_url(url.get_secret_value(), socket_timeout=2))


def cache_key(*parts: object) -> str:
    payload = json.dumps(parts, default=str, separators=(",", ":"))
    return PREFIX + hashlib.sha256(payload.encode()).hexdigest()


_inflight: dict[str, asyncio.Lock] = {}


async def cached(
    key: str, ttl_ms: int, produce: Callable[[], Awaitable[str]], *, fresh: bool
) -> tuple[str, bool]:
    """The cached value for `key`, or a new one from `produce`. Returns (value, came_from_cache)."""
    cache = get_cache()
    if not fresh:
        hit = await cache.get(key)
        if hit is not None:
            return hit, True
    lock = _inflight.setdefault(key, asyncio.Lock())
    try:
        async with lock:
            if not fresh:
                hit = await cache.get(key)
                if hit is not None:
                    return hit, True
            value = await produce()
            await cache.set(key, value, ttl_ms)
            return value, False
    finally:
        if not lock.locked():
            _inflight.pop(key, None)
