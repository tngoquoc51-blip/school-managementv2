---
name: redis-caching
description: Add Redis caching, sessions, rate limiting, and queues to an application. Use whenever the user mentions Redis, cache, TTL, session store, rate limit, pub/sub, or wants to make an API faster.
---

# Redis Caching

## Decide first
Cache only data that is read often and changes rarely. Measure the slow path before adding a cache.

## Patterns
- **Cache-aside**: read cache -> on miss read DB -> write cache with TTL.
- **Invalidate on write**: delete the key when the source changes; keep TTL as a safety net.
- **Key naming**: `app:entity:id:variant` (e.g. `school:student:42:profile`).
- **TTL with jitter** to avoid thundering herd; lock or single-flight for hot keys.
- **Rate limiting**: `INCR` + `EXPIRE` per `user:ip:window`, or a token bucket via Lua script.
- **Sessions/queues**: Redis lists/streams; for critical jobs use a real queue library (BullMQ, Celery, Sidekiq).

## Safety
- Never store secrets or unencrypted sensitive personal data without need.
- Set `maxmemory` and an eviction policy; do not use `KEYS *` in production (use `SCAN`).
- Treat the cache as disposable: the app must work (slower) if Redis is down.
- Provide a Docker snippet: `docker run -p 6379:6379 redis:7`.
