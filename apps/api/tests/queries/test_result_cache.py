import asyncio
import os

import pytest
from redis.asyncio import Redis

from sanjayawatch.services.result_cache import MemoryCache, RedisCache, cached, get_cache


async def test_memory_cache_expires() -> None:
    cache = MemoryCache()
    await cache.set("k", "v", ttl_ms=50)
    assert await cache.get("k") == "v"
    await asyncio.sleep(0.08)
    assert await cache.get("k") is None


async def test_concurrent_misses_run_the_query_once() -> None:
    get_cache.cache_clear()
    calls = 0

    async def produce() -> str:
        nonlocal calls
        calls += 1
        await asyncio.sleep(0.05)
        return "result"

    results = await asyncio.gather(
        *(cached("same-key", 5000, produce, fresh=False) for _ in range(10))
    )

    assert calls == 1
    assert [value for value, _ in results] == ["result"] * 10
    assert sum(1 for _, hit in results if hit) == 9


async def test_fresh_skips_the_cache_and_replaces_it() -> None:
    get_cache.cache_clear()
    values = iter(["first", "second"])

    async def produce() -> str:
        return next(values)

    assert await cached("fresh-key", 5000, produce, fresh=False) == ("first", False)
    assert await cached("fresh-key", 5000, produce, fresh=True) == ("second", False)
    assert await cached("fresh-key", 5000, produce, fresh=False) == ("second", True)


@pytest.mark.skipif("TEST_REDIS_URL" not in os.environ, reason="set TEST_REDIS_URL to test Redis")
async def test_redis_cache_round_trip_and_expiry() -> None:
    client = Redis.from_url(os.environ["TEST_REDIS_URL"])
    cache = RedisCache(client)
    await cache.set("sanjayawatch:test", "v", ttl_ms=100)
    assert await cache.get("sanjayawatch:test") == "v"
    await asyncio.sleep(0.15)
    assert await cache.get("sanjayawatch:test") is None
    await client.aclose()


async def test_redis_outage_is_a_miss_not_an_error() -> None:
    cache = RedisCache(Redis.from_url("redis://127.0.0.1:1/0", socket_timeout=0.2))
    assert await cache.get("k") is None
    await cache.set("k", "v", ttl_ms=1000)
