import { Hono } from "hono";
import { cors } from "hono/cors";
import { healthResponseDTOSchema } from "@chatgpt-compress/api-contract";
import { bodySizeCapMiddleware } from "./middleware/body-size-cap";
import {
  createInMemoryRateLimiter,
  rateLimitMiddleware,
  type RateLimiter,
} from "./middleware/rate-limit";
import { registerSessionRoutes } from "./routes/sessions";
import type { Repository } from "./repository/types";

export interface AppDeps {
  repository?: Repository;
  rateLimiter?: RateLimiter;
  allowedOrigins: string[];
  bodyCapBytes: number;
  rateLimitPerMinute: number;
}

type Vars = {
  repository: Repository | null;
};

export function createApp(deps: AppDeps): Hono<{ Variables: Vars }> {
  const app = new Hono<{ Variables: Vars }>();
  const rateLimiter =
    deps.rateLimiter ?? createInMemoryRateLimiter(deps.rateLimitPerMinute);
  const repository = deps.repository ?? null;

  app.use("*", cors({
    origin: (origin) => {
      if (!origin) return null;
      if (deps.allowedOrigins.includes(origin)) return origin;
      // Allow any chrome-extension:// origin so the extension can reach the API
      // from its built (unpacked) extension ID without ALLOWED_ORIGINS churn.
      if (origin.startsWith("chrome-extension://")) return origin;
      return null;
    },
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type"],
    maxAge: 600,
  }));

  app.use("*", bodySizeCapMiddleware(deps.bodyCapBytes));
  app.use("*", rateLimitMiddleware(rateLimiter));

  app.use("*", async (c, next) => {
    c.set("repository", repository);
    await next();
  });

  app.get("/v1/health", (c) =>
    c.json(healthResponseDTOSchema.parse({ status: "ok" })),
  );

  registerSessionRoutes(app);

  app.onError((err, c) => {
    // Last-resort error handler. Specific errors (404, 413, 429) are
    // returned by their handlers/middleware; this only catches unexpected
    // failures.
    console.error("api.unhandled", err);
    return c.json({ error: "internal_error" }, 500);
  });

  return app;
}
