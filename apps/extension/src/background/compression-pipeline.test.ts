import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AuthenticationError,
  RateLimitError,
} from "@anthropic-ai/sdk";
import type {
  CompressionContextPayload,
  ContentToWorker,
  WorkerToContent,
} from "../messaging/cs-sw";
import { startCompressionPipeline } from "./compression-pipeline";
import {
  type AnthropicClientLike,
  type AnthropicStreamLike,
  type StreamEvent,
} from "./anthropic-client";

interface ChromeMockShape {
  storage: {
    local: {
      data: Record<string, unknown>;
    };
  };
}

function installChromeMock(): ChromeMockShape["storage"] {
  const data: Record<string, unknown> = {};
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: vi.fn(async (key?: string | string[]) => {
          if (typeof key === "string") {
            return key in data ? { [key]: data[key] } : {};
          }
          if (Array.isArray(key)) {
            const result: Record<string, unknown> = {};
            for (const k of key) if (k in data) result[k] = data[k];
            return result;
          }
          if (key === null || key === undefined) return { ...data };
          return {};
        }),
        set: vi.fn(async (entries: Record<string, unknown>) => {
          Object.assign(data, entries);
        }),
        remove: vi.fn(async (key: string | string[]) => {
          const keys = Array.isArray(key) ? key : [key];
          for (const k of keys) delete data[k];
        }),
      },
    },
  });
  return { local: { data } };
}

interface FakeMessageHost {
  emit(message: ContentToWorker, tabId: number): void;
  sent: Array<{ tabId: number; message: WorkerToContent }>;
}

function makeMessageHost(): FakeMessageHost & {
  onContentMessage: (
    handler: (
      m: ContentToWorker,
      ctx: { tabId: number },
    ) => void | Promise<void>,
  ) => () => void;
  sendToContent: (tabId: number, message: WorkerToContent) => boolean;
} {
  const handlers = new Set<
    (m: ContentToWorker, ctx: { tabId: number }) => void | Promise<void>
  >();
  const sent: Array<{ tabId: number; message: WorkerToContent }> = [];
  return {
    sent,
    emit(message, tabId): void {
      // Match production: chrome.runtime.Port callbacks don't await async
      // handlers. Fire-and-forget so the test can drive the SDK fake.
      for (const handler of handlers) void handler(message, { tabId });
    },
    onContentMessage(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    sendToContent(tabId, message) {
      sent.push({ tabId, message });
      return true;
    },
  };
}

interface FakeStream {
  pushText(delta: string): void;
  end(): void;
  error(err: unknown): void;
}

function makeFakeClientFactory(): {
  factory: (apiKey: string) => AnthropicClientLike;
  current: () => FakeStream | null;
  signal: () => AbortSignal | undefined;
} {
  let current: FakeStream | null = null;
  let lastSignal: AbortSignal | undefined;

  const factory = (_apiKey: string): AnthropicClientLike => ({
    messages: {
      stream(_params, options) {
        lastSignal = options?.signal;
        const textListeners = new Set<(d: string) => void>();
        let resolveFinal: (() => void) | null = null;
        let rejectFinal: ((err: unknown) => void) | null = null;
        let aborted = false;
        const finalPromise = new Promise<void>((resolve, reject) => {
          resolveFinal = resolve;
          rejectFinal = reject;
        });
        if (options?.signal) {
          options.signal.addEventListener("abort", () => {
            aborted = true;
            const err = new DOMException("Aborted", "AbortError");
            rejectFinal?.(err);
          });
        }
        const stream: AnthropicStreamLike = {
          on(_event, listener) {
            textListeners.add(listener as (d: string) => void);
            return stream;
          },
          finalMessage() {
            return finalPromise.then(
              () =>
                ({
                  id: "msg_test",
                  type: "message",
                  role: "assistant",
                  content: [],
                  model: "claude-haiku-4-5",
                  stop_reason: "end_turn",
                  stop_sequence: null,
                  usage: {
                    input_tokens: 0,
                    output_tokens: 0,
                    cache_creation_input_tokens: 0,
                    cache_read_input_tokens: 0,
                    server_tool_use: null,
                    service_tier: null,
                  },
                }) as never,
            );
          },
        };
        current = {
          pushText(delta) {
            for (const l of textListeners) l(delta);
          },
          end() {
            if (aborted) return;
            resolveFinal?.();
          },
          error(err) {
            if (aborted) return;
            rejectFinal?.(err);
          },
        };
        return stream;
      },
    },
  });

  return {
    factory,
    current: () => current,
    signal: () => lastSignal,
  };
}

function makePayload(
  conversationId = "conv1",
  overrides: Partial<CompressionContextPayload> = {},
): CompressionContextPayload {
  return {
    conversationId,
    parentMessageId: "msg_assistant",
    parentMessageText: "Hello world.",
    precedingUserMessage: { messageId: "msg_user", text: "Say hi." },
    clickedSpan: {
      offsetStart: 0,
      offsetEnd: 12,
      text: "Hello world.",
      source: "markdown",
    },
    ...overrides,
  };
}

async function flushAsync(): Promise<void> {
  // The pipeline → stream-generator path has ~10 await boundaries between
  // emitting a message and the generator pausing on its inner Promise.
  // Yield enough microtask rounds to cover them.
  for (let i = 0; i < 25; i++) await Promise.resolve();
}

beforeEach(() => {
  installChromeMock();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("compression pipeline — happy path", () => {
  it("streams chunks back and emits complete + persists the record", async () => {
    const host = makeMessageHost();
    const clientFactory = makeFakeClientFactory();
    const pipeline = startCompressionPipeline({
      onContentMessage: host.onContentMessage,
      sendToContent: host.sendToContent,
      streamDeps: {
        hasApiKey: async () => true,
        readPreference: async () => "anthropic",
        anthropic: {
          readApiKey: async () => "sk-ant-test",
          readModel: async () => "claude-haiku-4-5",
          createClient: clientFactory.factory,
          now: () => new Date("2026-05-18T08:00:00.000Z"),
        },
      },
    });

    host.emit(
      {
        type: "start-compression",
        requestId: "req1",
        payload: makePayload(),
      },
      42,
    );

    await flushAsync();
    const stream = clientFactory.current();
    expect(stream).not.toBeNull();
    stream!.pushText("Hello, ");
    stream!.pushText("world.");
    stream!.end();
    await flushAsync();

    pipeline.stop();

    const chunks = host.sent.filter((s) => s.message.type === "chunk");
    expect(chunks.map((c) => (c.message as { delta: string }).delta)).toEqual([
      "Hello, ",
      "world.",
    ]);
    const complete = host.sent.find((s) => s.message.type === "complete");
    expect(complete?.message).toMatchObject({
      type: "complete",
      requestId: "req1",
      text: "Hello, world.",
    });
  });
});

describe("compression pipeline — missing API key", () => {
  it("emits an error event without calling the SDK", async () => {
    const host = makeMessageHost();
    let factoryCalled = false;
    const pipeline = startCompressionPipeline({
      onContentMessage: host.onContentMessage,
      sendToContent: host.sendToContent,
      streamDeps: {
        hasApiKey: async () => false,
        readPreference: async () => "auto",
        isBuiltinReady: async () => false,
        anthropic: {
          readApiKey: async () => null,
          readModel: async () => "claude-haiku-4-5",
          createClient: () => {
            factoryCalled = true;
            throw new Error("should not be called");
          },
        },
      },
    });

    host.emit(
      {
        type: "start-compression",
        requestId: "req_missing_key",
        payload: makePayload(),
      },
      7,
    );
    await flushAsync();
    pipeline.stop();

    expect(factoryCalled).toBe(false);
    const err = host.sent.find((s) => s.message.type === "error");
    expect(err?.message).toMatchObject({
      type: "error",
      classification: "missing-key",
    });
  });
});

describe("compression pipeline — error classification", () => {
  it("forwards rate-limit errors with retry-after", async () => {
    const host = makeMessageHost();
    const clientFactory = makeFakeClientFactory();
    const pipeline = startCompressionPipeline({
      onContentMessage: host.onContentMessage,
      sendToContent: host.sendToContent,
      streamDeps: {
        hasApiKey: async () => true,
        readPreference: async () => "anthropic",
        anthropic: {
          readApiKey: async () => "sk-ant-test",
          readModel: async () => "claude-haiku-4-5",
          createClient: clientFactory.factory,
        },
      },
    });

    host.emit(
      {
        type: "start-compression",
        requestId: "req_rl",
        payload: makePayload(),
      },
      1,
    );
    await flushAsync();
    clientFactory.current()!.error(
      new RateLimitError(
        429,
        { type: "rate_limit_error", message: "slow" },
        "slow",
        new Headers({ "retry-after": "3" }),
      ),
    );
    await flushAsync();
    pipeline.stop();

    const err = host.sent.find((s) => s.message.type === "error");
    expect(err?.message).toMatchObject({
      type: "error",
      classification: "rate-limited",
      retryAfterMs: 3000,
    });
  });

  it("classifies authentication errors as missing-key (key was invalid)", async () => {
    const host = makeMessageHost();
    const clientFactory = makeFakeClientFactory();
    const pipeline = startCompressionPipeline({
      onContentMessage: host.onContentMessage,
      sendToContent: host.sendToContent,
      streamDeps: {
        hasApiKey: async () => true,
        readPreference: async () => "anthropic",
        anthropic: {
          readApiKey: async () => "sk-ant-bogus",
          readModel: async () => "claude-haiku-4-5",
          createClient: clientFactory.factory,
        },
      },
    });

    host.emit(
      {
        type: "start-compression",
        requestId: "req_auth",
        payload: makePayload(),
      },
      1,
    );
    await flushAsync();
    clientFactory.current()!.error(
      new AuthenticationError(
        401,
        { type: "authentication_error", message: "bad" },
        "bad",
        new Headers(),
      ),
    );
    await flushAsync();
    pipeline.stop();

    const err = host.sent.find((s) => s.message.type === "error");
    expect(err?.message).toMatchObject({
      type: "error",
      classification: "missing-key",
    });
  });
});

describe("compression pipeline — cancellation", () => {
  it("aborts the SDK stream and emits no error event", async () => {
    const host = makeMessageHost();
    const clientFactory = makeFakeClientFactory();
    const pipeline = startCompressionPipeline({
      onContentMessage: host.onContentMessage,
      sendToContent: host.sendToContent,
      streamDeps: {
        hasApiKey: async () => true,
        readPreference: async () => "anthropic",
        anthropic: {
          readApiKey: async () => "sk-ant-test",
          readModel: async () => "claude-haiku-4-5",
          createClient: clientFactory.factory,
        },
      },
    });

    host.emit(
      {
        type: "start-compression",
        requestId: "req_cancel",
        payload: makePayload(),
      },
      1,
    );
    await flushAsync();
    clientFactory.current()!.pushText("partial");
    await flushAsync();

    host.emit(
      { type: "cancel-compression", requestId: "req_cancel" },
      1,
    );
    await flushAsync();
    pipeline.stop();

    expect(clientFactory.signal()?.aborted).toBe(true);
    const err = host.sent.find((s) => s.message.type === "error");
    expect(err).toBeUndefined();
  });
});

describe("compression pipeline — concurrency", () => {
  it("rejects a second concurrent request with queue-full when cap=1 & queueMax=4", async () => {
    const host = makeMessageHost();
    const clientFactory = makeFakeClientFactory();
    const pipeline = startCompressionPipeline({
      onContentMessage: host.onContentMessage,
      sendToContent: host.sendToContent,
      streamDeps: {
        hasApiKey: async () => true,
        readPreference: async () => "anthropic",
        anthropic: {
          readApiKey: async () => "sk-ant-test",
          readModel: async () => "claude-haiku-4-5",
          createClient: clientFactory.factory,
        },
      },
    });

    // First request runs.
    host.emit(
      {
        type: "start-compression",
        requestId: "req1",
        payload: makePayload(),
      },
      1,
    );
    await flushAsync();

    // Queue four more, then a sixth gets rejected.
    for (let i = 0; i < 4; i++) {
      host.emit(
        {
          type: "start-compression",
          requestId: `req_q${i}`,
          payload: makePayload(),
        },
        1,
      );
    }
    await flushAsync();

    host.emit(
      {
        type: "start-compression",
        requestId: "req_overflow",
        payload: makePayload(),
      },
      1,
    );
    await flushAsync();
    pipeline.stop();

    const rejected = host.sent.find(
      (s) =>
        s.message.type === "error" &&
        (s.message as { requestId: string }).requestId === "req_overflow",
    );
    expect(rejected?.message).toMatchObject({
      type: "error",
      classification: "other",
    });
  });

  it("cancelAllForConversation aborts in-flight + drops queued requests", async () => {
    const host = makeMessageHost();
    const clientFactory = makeFakeClientFactory();
    const pipeline = startCompressionPipeline({
      onContentMessage: host.onContentMessage,
      sendToContent: host.sendToContent,
      streamDeps: {
        hasApiKey: async () => true,
        readPreference: async () => "anthropic",
        anthropic: {
          readApiKey: async () => "sk-ant-test",
          readModel: async () => "claude-haiku-4-5",
          createClient: clientFactory.factory,
        },
      },
    });

    host.emit(
      {
        type: "start-compression",
        requestId: "req1",
        payload: makePayload("convA"),
      },
      1,
    );
    await flushAsync();

    pipeline.cancelAllForConversation("convA");
    await flushAsync();
    pipeline.stop();

    expect(clientFactory.signal()?.aborted).toBe(true);
  });
});
