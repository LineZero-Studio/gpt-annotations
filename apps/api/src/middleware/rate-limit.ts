import type { MiddlewareHandler } from "hono";

/**
 * In-memory fixed-window rate limiter. NOT production-safe on Vercel
 * serverless because instance memory is not shared across cold/hot
 * invocations. Documented limitation; production rate limiting is deferred
 * (see architecture.md).
 */

interface Bucket {
  windowStart: number;
  count: number;
}

const WINDOW_MS = 60_000;

export interface RateLimiter {
  consume(key: string): { ok: true } | { ok: false; retryAfterMs: number };
}

export function createInMemoryRateLimiter(perMinute: number): RateLimiter {
  const buckets = new Map<string, Bucket>();
  return {
    consume(key: string) {
      const now = Date.now();
      const bucket = buckets.get(key);
      if (!bucket || now - bucket.windowStart >= WINDOW_MS) {
        buckets.set(key, { windowStart: now, count: 1 });
        return { ok: true };
      }
      if (bucket.count >= perMinute) {
        return {
          ok: false,
          retryAfterMs: WINDOW_MS - (now - bucket.windowStart),
        };
      }
      bucket.count += 1;
      return { ok: true };
    },
  };
}

export function rateLimitMiddleware(
  limiter: RateLimiter,
): MiddlewareHandler {
  return async (c, next) => {
    const key = clientKey(c.req.raw);
    const result = limiter.consume(key);
    if (!result.ok) {
      const retryAfter = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
      c.header("Retry-After", String(retryAfter));
      return c.json(
        { error: "rate_limited", retryAfterSeconds: retryAfter },
        429,
      );
    }
    await next();
  };
}

function clientKey(req: Request): string {
  // Trust the platform-provided forwarded headers. On Vercel this is
  // x-forwarded-for; on @hono/node-server it is also populated.
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first && first.length > 0) return first;
  }
  return "unknown";
}
