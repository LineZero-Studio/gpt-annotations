import type { Hono } from "hono";
import { ZodError } from "zod";
import {
  forkRequestDTOSchema,
  forkResponseDTOSchema,
  loadResponseDTOSchema,
  publicSlugSchema,
  publishRequestDTOSchema,
  publishResponseDTOSchema,
} from "@chatgpt-compress/api-contract";
import type { Repository } from "../repository/types";

type AppType = Hono<{ Variables: { repository: Repository | null } }>;

export function registerSessionRoutes(app: AppType): void {
  app.post("/v1/sessions", async (c) => {
    const repository = c.get("repository");
    if (!repository) return c.json({ error: "repository_unavailable" }, 503);

    const raw = await c.req.json().catch(() => null);
    if (raw === null) return c.json({ error: "invalid_json" }, 400);

    const parsed = publishRequestDTOSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(formatZodError(parsed.error), 400);
    }

    const record = await repository.publishNew(parsed.data);
    return c.json(publishResponseDTOSchema.parse(record), 201);
  });

  app.get("/v1/sessions/:publicSlug", async (c) => {
    const repository = c.get("repository");
    if (!repository) return c.json({ error: "repository_unavailable" }, 503);

    const slug = publicSlugSchema.safeParse(c.req.param("publicSlug"));
    if (!slug.success) return c.json(formatZodError(slug.error), 400);

    const record = await repository.load(slug.data);
    if (!record) return c.json({ error: "not_found" }, 404);

    return c.json(loadResponseDTOSchema.parse(record));
  });

  app.post("/v1/sessions/:publicSlug/forks", async (c) => {
    const repository = c.get("repository");
    if (!repository) return c.json({ error: "repository_unavailable" }, 503);

    const slug = publicSlugSchema.safeParse(c.req.param("publicSlug"));
    if (!slug.success) return c.json(formatZodError(slug.error), 400);

    const raw = await c.req.json().catch(() => null);
    if (raw === null) return c.json({ error: "invalid_json" }, 400);

    const parsed = forkRequestDTOSchema.safeParse(raw);
    if (!parsed.success) return c.json(formatZodError(parsed.error), 400);

    const record = await repository.fork(slug.data, parsed.data);
    if (!record) return c.json({ error: "not_found" }, 404);

    return c.json(forkResponseDTOSchema.parse(record), 201);
  });
}

function formatZodError(error: ZodError): { error: "validation_error"; issues: unknown } {
  return { error: "validation_error", issues: error.issues };
}
