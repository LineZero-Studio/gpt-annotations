import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type {
  AnnotationDTO,
  PublishResponseDTO,
} from "@chatgpt-compress/api-contract";
import {
  ApiRateLimitedError,
  ApiUnreachableError,
} from "../api/client";
import { useShareFlow, type ShareInputs } from "./use-share-flow";

function makeAnnotation(): AnnotationDTO {
  return {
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
  };
}

function makeInputs(overrides: Partial<ShareInputs> = {}): ShareInputs {
  return {
    annotations: [makeAnnotation()],
    conversationId: "conv_1",
    conversationUrl: "https://chatgpt.com/c/conv_1",
    pageTitle: "Demo",
    ...overrides,
  };
}

function fakeClient(
  publishImpl?: () => Promise<PublishResponseDTO>,
): {
  publish: ReturnType<typeof vi.fn>;
  load: ReturnType<typeof vi.fn>;
  fork: ReturnType<typeof vi.fn>;
} {
  const fallback = async (): Promise<PublishResponseDTO> => ({
    publicSlug: "cmp_abcdefghijklmnopqrst",
    snapshot: {
      metadata: {
        chatgptConversationId: "conv_1",
        chatgptConversationUrl: "https://chatgpt.com/c/conv_1",
        pageTitle: "Demo",
        viewportWidth: 1440,
        viewportHeight: 900,
        devicePixelRatio: 2,
        extensionVersion: "0.0.0",
        capturedAt: "2026-05-20T08:00:00.000Z",
      },
      annotations: [makeAnnotation()],
    },
    canonSessionId: null,
    createdAt: "2026-05-20T08:00:00.000Z",
  });
  return {
    publish: vi.fn(publishImpl ?? fallback),
    load: vi.fn(),
    fork: vi.fn(),
  };
}

beforeEach(() => {
  vi.stubGlobal("chrome", {
    runtime: { id: "test-extension-id", getManifest: () => ({ version: "0.0.0" }) },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useShareFlow — readiness", () => {
  it("canShare is false without a conversationId", () => {
    const client = fakeClient();
    const { result } = renderHook(() =>
      useShareFlow(makeInputs({ conversationId: null }), {
        client: client as unknown as import("../api/client").ApiClient,
      }),
    );
    expect(result.current.canShare).toBe(false);
    expect(result.current.shareDisabledReason).toBeTruthy();
  });

  it("canShare is false with zero annotations", () => {
    const client = fakeClient();
    const { result } = renderHook(() =>
      useShareFlow(makeInputs({ annotations: [] }), {
        client: client as unknown as import("../api/client").ApiClient,
      }),
    );
    expect(result.current.canShare).toBe(false);
  });

  it("canShare is true with one annotation + conversationId", () => {
    const client = fakeClient();
    const { result } = renderHook(() =>
      useShareFlow(makeInputs(), { client: client as unknown as import("../api/client").ApiClient }),
    );
    expect(result.current.canShare).toBe(true);
    expect(result.current.shareDisabledReason).toBeNull();
  });
});

describe("useShareFlow — state transitions", () => {
  it("idle → preview → publishing → published", async () => {
    const client = fakeClient();
    const { result } = renderHook(() =>
      useShareFlow(makeInputs(), { client: client as unknown as import("../api/client").ApiClient }),
    );
    expect(result.current.state.kind).toBe("idle");
    act(() => result.current.open());
    expect(result.current.state.kind).toBe("preview");
    await act(async () => {
      await result.current.publish();
    });
    await waitFor(() => {
      expect(result.current.state.kind).toBe("published");
    });
    if (result.current.state.kind === "published") {
      expect(result.current.state.slug).toBe("cmp_abcdefghijklmnopqrst");
      expect(result.current.state.extensionUrl).toContain(
        "cmp_abcdefghijklmnopqrst",
      );
    }
  });

  it("preview → cancel goes back to idle and skips publish", () => {
    const client = fakeClient();
    const { result } = renderHook(() =>
      useShareFlow(makeInputs(), { client: client as unknown as import("../api/client").ApiClient }),
    );
    act(() => result.current.open());
    act(() => result.current.cancel());
    expect(result.current.state.kind).toBe("idle");
    expect(client.publish).not.toHaveBeenCalled();
  });

  it("publish failure → error state with retryable=true on rate-limit", async () => {
    const client = fakeClient(async () => {
      const err = new ApiRateLimitedError("slow", null);
      err.retryAfterMs = 3000;
      throw err;
    });
    const { result } = renderHook(() =>
      useShareFlow(makeInputs(), { client: client as unknown as import("../api/client").ApiClient }),
    );
    act(() => result.current.open());
    await act(async () => {
      await result.current.publish();
    });
    if (result.current.state.kind === "error") {
      expect(result.current.state.retryable).toBe(true);
      expect(result.current.state.message).toContain("3s");
    } else {
      throw new Error(`expected error state, got ${result.current.state.kind}`);
    }
  });

  it("error → retry calls publish again", async () => {
    let attempts = 0;
    const client = fakeClient(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new ApiUnreachableError("offline", new TypeError("Failed"));
      }
      return {
        publicSlug: "cmp_aaaaaaaaaaaaaaaa1234",
        snapshot: {
          metadata: {
            chatgptConversationId: "conv_1",
            chatgptConversationUrl: "https://chatgpt.com/c/conv_1",
            pageTitle: "Demo",
            viewportWidth: 1440,
            viewportHeight: 900,
            devicePixelRatio: 2,
            extensionVersion: "0.0.0",
            capturedAt: "2026-05-20T08:00:00.000Z",
          },
          annotations: [makeAnnotation()],
        },
        canonSessionId: null,
        createdAt: "2026-05-20T08:00:00.000Z",
      };
    });
    const { result } = renderHook(() =>
      useShareFlow(makeInputs(), { client: client as unknown as import("../api/client").ApiClient }),
    );
    act(() => result.current.open());
    await act(async () => {
      await result.current.publish();
    });
    expect(result.current.state.kind).toBe("error");
    await act(async () => {
      await result.current.publish();
    });
    await waitFor(() => {
      expect(result.current.state.kind).toBe("published");
    });
    expect(client.publish).toHaveBeenCalledTimes(2);
  });
});
