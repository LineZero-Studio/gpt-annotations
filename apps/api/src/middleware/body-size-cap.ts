import type { MiddlewareHandler } from "hono";

/**
 * Reject requests whose Content-Length exceeds the configured cap. Bounds
 * the cost of abusive clients before we touch the body. Requests without a
 * Content-Length header pass through; the route handler is responsible for
 * stream-side validation downstream.
 */
export function bodySizeCapMiddleware(maxBytes: number): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method === "GET" || c.req.method === "HEAD") {
      await next();
      return;
    }
    const header = c.req.header("content-length");
    if (header) {
      const length = Number.parseInt(header, 10);
      if (Number.isFinite(length) && length > maxBytes) {
        return c.json(
          { error: "payload_too_large", maxBytes },
          413,
        );
      }
    }
    await next();
  };
}
