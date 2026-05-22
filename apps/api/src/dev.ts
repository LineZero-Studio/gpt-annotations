import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { env } from "./env";

const app = createApp({
  allowedOrigins: env.allowedOrigins,
  bodyCapBytes: env.bodyCapBytes,
  rateLimitPerMinute: env.rateLimitPerMinute,
});

const port = Number.parseInt(process.env["PORT"] ?? "8787", 10);

serve({ fetch: app.fetch, port }, (info) => {
  // eslint-disable-next-line no-console
  console.log(`api listening on http://localhost:${info.port}`);
});
