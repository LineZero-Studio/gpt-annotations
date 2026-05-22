import { describe, expect, it } from "vitest";
import { AnnotationStore, anchorKey } from "./annotation-store";
import type { Anchor } from "../lib/chatgpt-dom";

function anchor(messageId = "msg1", offsetStart = 0, offsetEnd = 12): Anchor {
  return {
    messageId,
    span: {
      offsetStart,
      offsetEnd,
      text: "Hello world.",
      source: "markdown",
    },
  };
}

function openBubbleArgs(
  overrides: Partial<{
    requestId: string;
    conversationId: string;
    anchor: Anchor;
    anchorPoint: { x: number; y: number };
    capturedParentMessageText: string;
    capturedPrecedingUserMessageText: string | null;
  }> = {},
) {
  return {
    requestId: "req1",
    conversationId: "conv1",
    anchor: anchor(),
    anchorPoint: { x: 0, y: 0 },
    capturedParentMessageText: "Hello world. And some more context.",
    capturedPrecedingUserMessageText: "Say hi.",
    ...overrides,
  };
}

describe("AnnotationStore", () => {
  it("starts empty", () => {
    const store = new AnnotationStore();
    expect(store.getState()).toEqual({
      conversationId: null,
      bubble: null,
      annotations: {},
    });
  });

  it("emits + auto-saves an annotation on stream complete", () => {
    const store = new AnnotationStore();
    let notifications = 0;
    store.subscribe(() => {
      notifications += 1;
    });

    store.openBubble(openBubbleArgs());
    expect(store.getState().bubble?.kind).toBe("streaming");

    store.appendChunk("req1", "Hello, ");
    store.appendChunk("req1", "world.");
    const state = store.getState();
    expect(state.bubble?.kind).toBe("streaming");
    if (state.bubble?.kind === "streaming") {
      expect(state.bubble.text).toBe("Hello, world.");
    }

    store.completeRequest("req1", "Hello, world.", {
      model: "claude-haiku-4-5",
      promptVersion: "1",
      generatedAt: "2026-05-18T08:00:00.000Z",
    });
    expect(store.getState().bubble?.kind).toBe("complete");
    // Auto-saved annotation lives in the annotations map keyed by anchor.
    const annotations = Object.values(store.getState().annotations);
    expect(annotations).toHaveLength(1);
    expect(annotations[0]?.compressionText).toBe("Hello, world.");
    expect(annotations[0]?.capturedParentMessageText).toBe(
      "Hello world. And some more context.",
    );
    expect(notifications).toBeGreaterThanOrEqual(4);
  });

  it("ignores chunks/complete for stale requestIds", () => {
    const store = new AnnotationStore();
    store.openBubble(openBubbleArgs({ requestId: "current" }));
    store.appendChunk("stale", "ignored");
    const state = store.getState();
    if (state.bubble?.kind === "streaming") {
      expect(state.bubble.text).toBe("");
    }
  });

  it("transitions to error state with classification + message", () => {
    const store = new AnnotationStore();
    store.openBubble(openBubbleArgs({ requestId: "r" }));
    store.failRequest("r", "rate-limited", "slow down", 1500);
    const state = store.getState();
    expect(state.bubble?.kind).toBe("error");
    if (state.bubble?.kind === "error") {
      expect(state.bubble.classification).toBe("rate-limited");
      expect(state.bubble.retryAfterMs).toBe(1500);
    }
    // Errors don't save an annotation.
    expect(Object.values(state.annotations)).toHaveLength(0);
  });

  it("closeBubble clears the bubble without touching annotations", () => {
    const store = new AnnotationStore();
    store.openBubble(openBubbleArgs({ requestId: "r" }));
    store.completeRequest("r", "ok", {
      model: "m",
      promptVersion: "1",
      generatedAt: "2026-05-18T08:00:00.000Z",
    });
    store.closeBubble();
    expect(store.getState().bubble).toBeNull();
    expect(Object.values(store.getState().annotations)).toHaveLength(1);
  });

  it("setConversationId resets annotations + bubble", () => {
    const store = new AnnotationStore();
    store.setConversationId("convA");
    store.openBubble(openBubbleArgs({ conversationId: "convA" }));
    store.setConversationId("convB");
    const state = store.getState();
    expect(state.conversationId).toBe("convB");
    expect(state.bubble).toBeNull();
    expect(state.annotations).toEqual({});
  });

  it("saveAnnotation + removeAnnotation update by anchor key", () => {
    const store = new AnnotationStore();
    const a = anchor();
    store.saveAnnotation({
      messageId: a.messageId,
      span: a.span,
      capturedParentMessageText: "Hello world.",
      capturedPrecedingUserMessageText: null,
      compressionText: "greet",
      model: "claude-haiku-4-5",
      promptVersion: "1",
      generatedAt: "2026-05-18T08:00:00.000Z",
    });
    const key = anchorKey({ messageId: a.messageId, span: a.span });
    expect(store.getState().annotations[key]?.compressionText).toBe("greet");

    store.removeAnnotation(a.messageId, a.span);
    expect(store.getState().annotations).toEqual({});
  });

  it("findOverlappingAnnotation matches by anchor overlap", () => {
    const store = new AnnotationStore();
    store.saveAnnotation({
      messageId: "msg1",
      span: {
        offsetStart: 10,
        offsetEnd: 50,
        text: "x",
        source: "markdown",
      },
      capturedParentMessageText: "p",
      capturedPrecedingUserMessageText: null,
      compressionText: "c",
      model: "m",
      promptVersion: "1",
      generatedAt: "2026-05-18T08:00:00.000Z",
    });

    // Identical span overlaps.
    expect(
      store.findOverlappingAnnotation({
        messageId: "msg1",
        span: {
          offsetStart: 10,
          offsetEnd: 50,
          text: "x",
          source: "markdown",
        },
      }),
    ).not.toBeNull();

    // Mostly-overlapping span overlaps.
    expect(
      store.findOverlappingAnnotation({
        messageId: "msg1",
        span: {
          offsetStart: 15,
          offsetEnd: 45,
          text: "x",
          source: "markdown",
        },
      }),
    ).not.toBeNull();

    // Different messageId doesn't match.
    expect(
      store.findOverlappingAnnotation({
        messageId: "msg2",
        span: {
          offsetStart: 10,
          offsetEnd: 50,
          text: "x",
          source: "markdown",
        },
      }),
    ).toBeNull();

    // Non-overlapping span doesn't match.
    expect(
      store.findOverlappingAnnotation({
        messageId: "msg1",
        span: {
          offsetStart: 100,
          offsetEnd: 150,
          text: "x",
          source: "markdown",
        },
      }),
    ).toBeNull();
  });

  it("restartBubble resets to streaming and returns the replay payload", () => {
    const store = new AnnotationStore();
    store.openBubble(openBubbleArgs({ requestId: "r1" }));
    store.completeRequest("r1", "first take", {
      model: "m",
      promptVersion: "1",
      generatedAt: "2026-05-18T08:00:00.000Z",
    });
    const result = store.restartBubble("r2");
    expect(result).not.toBeNull();
    expect(result!.payload.parentMessageText).toBe(
      "Hello world. And some more context.",
    );
    expect(result!.payload.clickedSpan.text).toBe("Hello world.");
    const bubble = store.getState().bubble;
    expect(bubble?.kind).toBe("streaming");
    if (bubble?.kind === "streaming") {
      expect(bubble.requestId).toBe("r2");
      expect(bubble.text).toBe("");
    }
  });

  it("deleteCurrentAnnotation removes the annotation + closes the bubble", () => {
    const store = new AnnotationStore();
    store.openBubble(openBubbleArgs({ requestId: "r" }));
    store.completeRequest("r", "x", {
      model: "m",
      promptVersion: "1",
      generatedAt: "2026-05-18T08:00:00.000Z",
    });
    expect(Object.values(store.getState().annotations)).toHaveLength(1);
    expect(store.getState().bubble).not.toBeNull();
    const removed = store.deleteCurrentAnnotation();
    expect(removed).not.toBeNull();
    expect(Object.values(store.getState().annotations)).toHaveLength(0);
    expect(store.getState().bubble).toBeNull();
  });

  it("deleteCurrentAnnotation no-ops when no bubble is open", () => {
    const store = new AnnotationStore();
    expect(store.deleteCurrentAnnotation()).toBeNull();
  });

  it("openExistingAnnotation re-opens a saved annotation as a complete bubble", () => {
    const store = new AnnotationStore();
    store.setConversationId("conv1");
    const a = anchor();
    store.saveAnnotation({
      messageId: a.messageId,
      span: a.span,
      capturedParentMessageText: "Hello world.",
      capturedPrecedingUserMessageText: "Say hi.",
      compressionText: "A greeting.",
      model: "claude-haiku-4-5",
      promptVersion: "1",
      generatedAt: "2026-05-18T08:00:00.000Z",
    });
    const saved = Object.values(store.getState().annotations)[0]!;
    store.openExistingAnnotation({
      annotation: saved,
      anchorPoint: { x: 50, y: 60 },
    });
    const bubble = store.getState().bubble;
    expect(bubble?.kind).toBe("complete");
    if (bubble?.kind === "complete") {
      expect(bubble.text).toBe("A greeting.");
      expect(bubble.metadata.model).toBe("claude-haiku-4-5");
    }
  });
});
