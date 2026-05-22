import { describe, expect, it, vi } from "vitest";
import type {
  PublishResponseDTO,
  SessionSnapshotDTO,
} from "@chatgpt-compress/api-contract";
import {
  ApiNotFoundError,
  ApiPayloadTooLargeError,
  ApiRateLimitedError,
  ApiResponseShapeError,
  ApiServerError,
  ApiUnreachableError,
  ApiValidationError,
  createApiClient,
} from "./client";

function makeSnapshot(): SessionSnapshotDTO {
  return {
    metadata: {
      chatgptConversationId: "conv_1",
      chatgptConversationUrl: "https://chatgpt.com/c/conv_1",
      pageTitle: "Demo",
      viewportWidth: 1440,
      viewportHeight: 900,
      devicePixelRatio: 2,
      extensionVersion: "0.1.0",
      capturedAt: "2026-05-20T08:00:00.000Z",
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
        capturedParentMessageText: "Hello world.",
        capturedPrecedingUserMessageText: "Say hi.",
        compressionText: "A greeting.",
        model: "claude-haiku-4-5",
        promptVersion: "1",
        generatedAt: "2026-05-20T08:00:00.000Z",
      },
    ],
  };
}

function makePublishResponse(slug = "cmp_abcdefghijklmnopqrst"): PublishResponseDTO {
  return {
    publicSlug: slug,
    snapshot: makeSnapshot(),
    canonSessionId: null,
    createdAt: "2026-05-20T08:00:00.000Z",
  };
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

describe("ApiClient.publish", () => {
  it("POSTs the snapshot and returns the parsed response", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(makePublishResponse(), { status: 201 }),
    );
    const client = createApiClient({
      readBaseUrl: async () => "https://api.example.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const result = await client.publish(makeSnapshot());
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]! as unknown as [
      string,
      RequestInit | undefined,
    ];
    expect(url).toBe("https://api.example.test/v1/sessions");
    expect(init?.method).toBe("POST");
    expect(JSON.parse((init?.body as string) ?? "{}")).toEqual({
      snapshot: makeSnapshot(),
    });
    expect(result.publicSlug).toBe("cmp_abcdefghijklmnopqrst");
  });

  it("maps 400 → ApiValidationError", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(
        { error: "validation_error", issues: [{ path: ["snapshot"] }] },
        { status: 400 },
      ),
    );
    const client = createApiClient({
      readBaseUrl: async () => "https://api.example.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(client.publish(makeSnapshot())).rejects.toBeInstanceOf(
      ApiValidationError,
    );
  });

  it("maps 413 → ApiPayloadTooLargeError", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response("", { status: 413 }),
    );
    const client = createApiClient({
      readBaseUrl: async () => "https://api.example.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(client.publish(makeSnapshot())).rejects.toBeInstanceOf(
      ApiPayloadTooLargeError,
    );
  });

  it("maps 429 → ApiRateLimitedError with retry-after", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response("", {
        status: 429,
        headers: { "retry-after": "5" },
      }),
    );
    const client = createApiClient({
      readBaseUrl: async () => "https://api.example.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const err = await client.publish(makeSnapshot()).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ApiRateLimitedError);
    expect((err as ApiRateLimitedError).retryAfterMs).toBe(5000);
  });

  it("maps 500 → ApiServerError", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response("", { status: 500 }),
    );
    const client = createApiClient({
      readBaseUrl: async () => "https://api.example.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(client.publish(makeSnapshot())).rejects.toBeInstanceOf(
      ApiServerError,
    );
  });

  it("maps fetch rejection → ApiUnreachableError", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const client = createApiClient({
      readBaseUrl: async () => "https://api.example.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(client.publish(makeSnapshot())).rejects.toBeInstanceOf(
      ApiUnreachableError,
    );
  });

  it("maps bad JSON → ApiResponseShapeError", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response("not json", {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const client = createApiClient({
      readBaseUrl: async () => "https://api.example.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(client.publish(makeSnapshot())).rejects.toBeInstanceOf(
      ApiResponseShapeError,
    );
  });

  it("maps schema-mismatching body → ApiResponseShapeError", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ totally: "wrong" }, { status: 201 }),
    );
    const client = createApiClient({
      readBaseUrl: async () => "https://api.example.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(client.publish(makeSnapshot())).rejects.toBeInstanceOf(
      ApiResponseShapeError,
    );
  });
});

describe("ApiClient.load", () => {
  it("GETs by slug and returns parsed response", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(makePublishResponse()),
    );
    const client = createApiClient({
      readBaseUrl: async () => "https://api.example.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const result = await client.load("cmp_abcdefghijklmnopqrst");
    const [url, init] = fetchImpl.mock.calls[0]! as unknown as [
      string,
      RequestInit | undefined,
    ];
    expect(url).toBe(
      "https://api.example.test/v1/sessions/cmp_abcdefghijklmnopqrst",
    );
    expect(init?.method).toBe("GET");
    expect(result.snapshot.annotations).toHaveLength(1);
  });

  it("maps 404 → ApiNotFoundError", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ error: "not_found" }, { status: 404 }),
    );
    const client = createApiClient({
      readBaseUrl: async () => "https://api.example.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(client.load("cmp_doesnotexist1234567")).rejects.toBeInstanceOf(
      ApiNotFoundError,
    );
  });
});

describe("ApiClient.fork", () => {
  it("POSTs to /forks with the snapshot", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(makePublishResponse("cmp_bbbbbbbbbbbbbbbb5678"), {
        status: 201,
      }),
    );
    const client = createApiClient({
      readBaseUrl: async () => "https://api.example.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const result = await client.fork(
      "cmp_aaaaaaaaaaaaaaaa1234",
      makeSnapshot(),
    );
    const [url, init] = fetchImpl.mock.calls[0]! as unknown as [
      string,
      RequestInit | undefined,
    ];
    expect(url).toBe(
      "https://api.example.test/v1/sessions/cmp_aaaaaaaaaaaaaaaa1234/forks",
    );
    expect(init?.method).toBe("POST");
    expect(result.publicSlug).toBe("cmp_bbbbbbbbbbbbbbbb5678");
  });
});
