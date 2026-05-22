import { createApp } from "./app";
import { env } from "./env";

/**
 * Vercel Node serverless handler entrypoint.
 *
 * The repository binding (Drizzle + Neon) is wired in story 02-03 once a
 * real DATABASE_URL is available. Until then the deployed health endpoint
 * works but session routes are not registered.
 */
const app = createApp({
  allowedOrigins: env.allowedOrigins,
  bodyCapBytes: env.bodyCapBytes,
  rateLimitPerMinute: env.rateLimitPerMinute,
});

export default async function handler(req: Request): Promise<Response> {
  return app.fetch(req);
}

export { app };
