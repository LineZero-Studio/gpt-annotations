import { beforeEach, describe, expect, it } from "vitest";
import type { SessionSnapshotDTO } from "@chatgpt-compress/api-contract";
import { createApp } from "../app";
import { createInMemoryRepository } from "../repository/in-memory-repository";
import { createFixedSlugGenerator } from "../repository/slug-generator";

function makeSnapshot(overrides: Partial<SessionSnapshotDTO> = {}): SessionSnapshotDTO {
  return {
    metadata: {
      chatgptConversationId: "conv_1",
      chatgptConversationUrl: "https://chatgpt.com/c/conv_1",
      pageTitle: "Sample conversation",
      viewportWidth: 1440,
      viewportHeight: 900,
      devicePixelRatio: 2,
      extensionVersion: "0.1.0",
      capturedAt: "2026-05-18T08:00:00.000Z",
    },
    annotations: [
      {
        messageId: "msg_1",
        span: {
          offsetStart: 0,
          offsetEnd: 12,
          text: "Hello world.",
          source: "markdown",
        },
        capturedParentMessageText: "Hello world. And some more context.",
        capturedPrecedingUserMessageText: "What did you say?",
        compressionText: "A greeting.",
        model: "claude-haiku-4-5",
        promptVersion: "1",
        generatedAt: "2026-05-18T08:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

async function readJson<T = Record<string, unknown>>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

function makeApp(tokens: string[]) {
  const slugGenerator = createFixedSlugGenerator(tokens);
  const repository = createInMemoryRepository(slugGenerator);
  const app = createApp({
    repository,
    allowedOrigins: [],
    bodyCapBytes: 4 * 1024 * 1024,
    rateLimitPerMinute: 1000,
  });
  return { app, repository, slugGenerator };
}

describe("POST /v1/sessions (publish)", () => {
  it("creates a session and returns slug + null canon", async () => {
    const { app } = makeApp(["aaaaaaaaaaaaaaaa1234"]);
    const res = await app.request("/v1/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ snapshot: makeSnapshot() }),
    });
    expect(res.status).toBe(201);
    const body = await readJson<Record<string, any>>(res);
    expect(body.publicSlug).toBe("cmp_aaaaaaaaaaaaaaaa1234");
    expect(body.canonSessionId).toBeNull();
    expect(body.snapshot.annotations).toHaveLength(1);
  });

  it("returns 400 with Zod issues on invalid payload", async () => {
    const { app } = makeApp([]);
    const res = await app.request("/v1/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ snapshot: { metadata: {}, annotations: [] } }),
    });
    expect(res.status).toBe(400);
    const body = await readJson<Record<string, any>>(res);
    expect(body.error).toBe("validation_error");
    expect(Array.isArray(body.issues)).toBe(true);
  });

  it("returns 400 on invalid JSON", async () => {
    const { app } = makeApp([]);
    const res = await app.request("/v1/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "not json",
    });
    expect(res.status).toBe(400);
  });
});

describe("GET /v1/sessions/:publicSlug (load)", () => {
  it("returns the session with canon=null when it is the latest", async () => {
    const { app } = makeApp(["aaaaaaaaaaaaaaaa1234"]);
    const publish = await app.request("/v1/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ snapshot: makeSnapshot() }),
    });
    const { publicSlug } = await readJson<{ publicSlug: string }>(publish);

    const load = await app.request(`/v1/sessions/${publicSlug}`);
    expect(load.status).toBe(200);
    const body = await readJson<Record<string, any>>(load);
    expect(body.publicSlug).toBe(publicSlug);
    expect(body.canonSessionId).toBeNull();
  });

  it("returns 404 for unknown slugs", async () => {
    const { app } = makeApp([]);
    const res = await app.request("/v1/sessions/cmp_unknownunknownunknown");
    expect(res.status).toBe(404);
  });

  it("returns 400 for malformed slugs", async () => {
    const { app } = makeApp([]);
    const res = await app.request("/v1/sessions/not-a-real-slug");
    expect(res.status).toBe(400);
  });
});

describe("POST /v1/sessions/:publicSlug/forks (fork)", () => {
  let app: ReturnType<typeof makeApp>["app"];
  let parentSlug: string;

  beforeEach(async () => {
    ({ app } = makeApp([
      "aaaaaaaaaaaaaaaa1234",
      "bbbbbbbbbbbbbbbb5678",
    ]));
    const publish = await app.request("/v1/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ snapshot: makeSnapshot() }),
    });
    parentSlug = (await readJson<{ publicSlug: string }>(publish)).publicSlug;
  });

  it("creates a fork under the same revision root", async () => {
    const fork = await app.request(`/v1/sessions/${parentSlug}/forks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ snapshot: makeSnapshot({ annotations: [
        {
          messageId: "msg_2",
          span: { offsetStart: 0, offsetEnd: 3, text: "abc", source: "plain" },
          capturedParentMessageText: "abc",
          capturedPrecedingUserMessageText: null,
          compressionText: "edit.",
          model: "claude-haiku-4-5",
          promptVersion: "1",
          generatedAt: "2026-05-18T08:01:00.000Z",
        },
      ] }) }),
    });
    expect(fork.status).toBe(201);
    const body = await readJson<Record<string, any>>(fork);
    expect(body.publicSlug).toBe("cmp_bbbbbbbbbbbbbbbb5678");
    expect(body.canonSessionId).toBeNull();
  });

  it("forking makes the parent return canon = new slug", async () => {
    const fork = await app.request(`/v1/sessions/${parentSlug}/forks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ snapshot: makeSnapshot() }),
    });
    const newSlug = (await readJson<{ publicSlug: string }>(fork)).publicSlug;

    const reload = await app.request(`/v1/sessions/${parentSlug}`);
    const body = await readJson<Record<string, any>>(reload);
    expect(body.canonSessionId).toBe(newSlug);
  });

  it("returns 404 when parent slug doesn't exist", async () => {
    const res = await app.request("/v1/sessions/cmp_doesnotexist1234567/forks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ snapshot: makeSnapshot() }),
    });
    expect(res.status).toBe(404);
  });
});

describe("503 when repository is not bound", () => {
  it("publish returns 503", async () => {
    const app = createApp({
      allowedOrigins: [],
      bodyCapBytes: 4 * 1024 * 1024,
      rateLimitPerMinute: 1000,
    });
    const res = await app.request("/v1/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ snapshot: makeSnapshot() }),
    });
    expect(res.status).toBe(503);
  });

  it("load returns 503", async () => {
    const app = createApp({
      allowedOrigins: [],
      bodyCapBytes: 4 * 1024 * 1024,
      rateLimitPerMinute: 1000,
    });
    const res = await app.request("/v1/sessions/cmp_aaaaaaaaaaaaaaaa1234");
    expect(res.status).toBe(503);
  });
});
