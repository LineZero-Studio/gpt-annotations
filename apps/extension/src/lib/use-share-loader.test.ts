import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { LoadResponseDTO } from "@chatgpt-compress/api-contract";
import { ApiNotFoundError, ApiUnreachableError } from "../api/client";
import { useShareLoader } from "./use-share-loader";

function makeRecord(slug = "cmp_abcdefghijklmnopqrst"): LoadResponseDTO {
  return {
    publicSlug: slug,
    snapshot: {
      metadata: {
        chatgptConversationId: "conv_1",
        chatgptConversationUrl: "https://chatgpt.com/c/conv_1",
        pageTitle: "Demo",
        viewportWidth: 1440,
        viewportHeight: 900,
        devicePixelRatio: 2,
        extensionVersion: "0.0.0",
        capturedAt: "2026-05-22T08:00:00.000Z",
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
          capturedPrecedingUserMessageText: null,
          compressionText: "A greeting.",
          model: "claude-haiku-4-5",
          promptVersion: "1",
          generatedAt: "2026-05-22T08:00:00.000Z",
        },
      ],
    },
    canonSessionId: null,
    createdAt: "2026-05-22T08:00:00.000Z",
  };
}

function fakeClient(loadImpl?: () => Promise<LoadResponseDTO>) {
  return {
    publish: vi.fn(),
    load: vi.fn(loadImpl ?? (async () => makeRecord())),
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

describe("useShareLoader", () => {
  it("idle by default", () => {
    const client = fakeClient();
    const { result } = renderHook(() =>
      useShareLoader({
        client: client as unknown as import("../api/client").ApiClient,
        initialHash: "",
      }),
    );
    expect(result.current.state.kind).toBe("idle");
  });

  it("load(slug) → loaded with the response", async () => {
    const client = fakeClient();
    const { result } = renderHook(() =>
      useShareLoader({
        client: client as unknown as import("../api/client").ApiClient,
        initialHash: "",
      }),
    );
    await act(async () => {
      await result.current.load("cmp_abcdefghijklmnopqrst");
    });
    expect(result.current.state.kind).toBe("loaded");
    if (result.current.state.kind === "loaded") {
      expect(result.current.state.record.publicSlug).toBe(
        "cmp_abcdefghijklmnopqrst",
      );
    }
  });

  it("load(garbage) → error without calling the client", async () => {
    const client = fakeClient();
    const { result } = renderHook(() =>
      useShareLoader({
        client: client as unknown as import("../api/client").ApiClient,
        initialHash: "",
      }),
    );
    await act(async () => {
      await result.current.load("not a slug");
    });
    expect(result.current.state.kind).toBe("error");
    expect(client.load).not.toHaveBeenCalled();
  });

  it("404 → non-retryable error", async () => {
    const client = fakeClient(async () => {
      throw new ApiNotFoundError("missing", null);
    });
    const { result } = renderHook(() =>
      useShareLoader({
        client: client as unknown as import("../api/client").ApiClient,
        initialHash: "",
      }),
    );
    await act(async () => {
      await result.current.load("cmp_abcdefghijklmnopqrst");
    });
    if (result.current.state.kind === "error") {
      expect(result.current.state.retryable).toBe(false);
    } else {
      throw new Error("expected error state");
    }
  });

  it("unreachable → retryable error, reload re-fires", async () => {
    let attempts = 0;
    const client = fakeClient(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new ApiUnreachableError("offline", new TypeError("Failed"));
      }
      return makeRecord();
    });
    const { result } = renderHook(() =>
      useShareLoader({
        client: client as unknown as import("../api/client").ApiClient,
        initialHash: "",
      }),
    );
    await act(async () => {
      await result.current.load("cmp_abcdefghijklmnopqrst");
    });
    expect(result.current.state.kind).toBe("error");
    await act(async () => {
      await result.current.reload();
    });
    await waitFor(() => {
      expect(result.current.state.kind).toBe("loaded");
    });
    expect(client.load).toHaveBeenCalledTimes(2);
  });

  it("close() goes back to idle from loaded", async () => {
    const client = fakeClient();
    const { result } = renderHook(() =>
      useShareLoader({
        client: client as unknown as import("../api/client").ApiClient,
        initialHash: "",
      }),
    );
    await act(async () => {
      await result.current.load("cmp_abcdefghijklmnopqrst");
    });
    act(() => result.current.close());
    expect(result.current.state.kind).toBe("idle");
  });

  it("initialHash triggers auto-load on mount", async () => {
    const client = fakeClient();
    renderHook(() =>
      useShareLoader({
        client: client as unknown as import("../api/client").ApiClient,
        initialHash: "#share=cmp_abcdefghijklmnopqrst",
      }),
    );
    await waitFor(() => {
      expect(client.load).toHaveBeenCalledWith("cmp_abcdefghijklmnopqrst");
    });
  });
});
