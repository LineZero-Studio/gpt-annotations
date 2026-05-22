import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type {
  ForkResponseDTO,
  SessionSnapshotDTO,
} from "@chatgpt-compress/api-contract";
import { ApiNotFoundError, ApiUnreachableError } from "../api/client";
import { useForkFlow } from "./use-fork-flow";

function makeSnapshot(): SessionSnapshotDTO {
  return {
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
  };
}

function makeForkResponse(slug = "cmp_bbbbbbbbbbbbbbbb5678"): ForkResponseDTO {
  return {
    publicSlug: slug,
    snapshot: makeSnapshot(),
    canonSessionId: null,
    createdAt: "2026-05-22T08:01:00.000Z",
  };
}

function fakeClient(forkImpl?: () => Promise<ForkResponseDTO>) {
  return {
    publish: vi.fn(),
    load: vi.fn(),
    fork: vi.fn(forkImpl ?? (async () => makeForkResponse())),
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

describe("useForkFlow", () => {
  it("idle until start() opens the confirmation dialog", () => {
    const client = fakeClient();
    const { result } = renderHook(() =>
      useForkFlow({
        client: client as unknown as import("../api/client").ApiClient,
      }),
    );
    expect(result.current.state.kind).toBe("idle");
    act(() => result.current.start("cmp_aaaaaaaaaaaaaaaa1234", makeSnapshot()));
    expect(result.current.state.kind).toBe("confirming");
  });

  it("confirming → forking → forked on success", async () => {
    const client = fakeClient();
    const { result } = renderHook(() =>
      useForkFlow({
        client: client as unknown as import("../api/client").ApiClient,
      }),
    );
    act(() => result.current.start("cmp_aaaaaaaaaaaaaaaa1234", makeSnapshot()));
    await act(async () => {
      await result.current.confirm();
    });
    await waitFor(() => {
      expect(result.current.state.kind).toBe("forked");
    });
    if (result.current.state.kind === "forked") {
      expect(result.current.state.newSlug).toBe(
        "cmp_bbbbbbbbbbbbbbbb5678",
      );
    }
  });

  it("cancel from confirming goes back to idle and skips fork", () => {
    const client = fakeClient();
    const { result } = renderHook(() =>
      useForkFlow({
        client: client as unknown as import("../api/client").ApiClient,
      }),
    );
    act(() => result.current.start("cmp_aaaaaaaaaaaaaaaa1234", makeSnapshot()));
    act(() => result.current.cancel());
    expect(result.current.state.kind).toBe("idle");
    expect(client.fork).not.toHaveBeenCalled();
  });

  it("retryable error on transient failure, retry succeeds", async () => {
    let attempts = 0;
    const client = fakeClient(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new ApiUnreachableError("offline", new TypeError("Failed"));
      }
      return makeForkResponse();
    });
    const { result } = renderHook(() =>
      useForkFlow({
        client: client as unknown as import("../api/client").ApiClient,
      }),
    );
    act(() => result.current.start("cmp_aaaaaaaaaaaaaaaa1234", makeSnapshot()));
    await act(async () => {
      await result.current.confirm();
    });
    expect(result.current.state.kind).toBe("error");
    await act(async () => {
      await result.current.confirm();
    });
    await waitFor(() => {
      expect(result.current.state.kind).toBe("forked");
    });
    expect(client.fork).toHaveBeenCalledTimes(2);
  });

  it("not-found is non-retryable", async () => {
    const client = fakeClient(async () => {
      throw new ApiNotFoundError("nope", null);
    });
    const { result } = renderHook(() =>
      useForkFlow({
        client: client as unknown as import("../api/client").ApiClient,
      }),
    );
    act(() => result.current.start("cmp_aaaaaaaaaaaaaaaa1234", makeSnapshot()));
    await act(async () => {
      await result.current.confirm();
    });
    if (result.current.state.kind === "error") {
      expect(result.current.state.retryable).toBe(false);
    } else {
      throw new Error("expected error state");
    }
  });
});
