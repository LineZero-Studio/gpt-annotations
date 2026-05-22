import { describe, expect, it } from "vitest";
import {
  annotationDTOSchema,
  publicSlugSchema,
  sessionSnapshotDTOSchema,
} from "./schemas";
import { limits } from "./limits";

const validAnnotation = {
  messageId: "msg_abc",
  span: {
    offsetStart: 0,
    offsetEnd: 12,
    text: "Hello world.",
    source: "markdown" as const,
  },
  capturedParentMessageText: "Hello world. And some more context.",
  capturedPrecedingUserMessageText: "What did you say?",
  compressionText: "A greeting.",
  model: "claude-haiku-4-5",
  promptVersion: "1",
  generatedAt: "2026-05-18T08:00:00.000Z",
};

const validMetadata = {
  chatgptConversationId: "conv_123",
  chatgptConversationUrl: "https://chatgpt.com/c/conv_123",
  pageTitle: "Some Title",
  viewportWidth: 1440,
  viewportHeight: 900,
  devicePixelRatio: 2,
  extensionVersion: "0.1.0",
  capturedAt: "2026-05-18T08:00:00.000Z",
};

describe("publicSlugSchema", () => {
  it("accepts well-formed slugs", () => {
    expect(publicSlugSchema.parse("cmp_abcdef1234567890")).toBe(
      "cmp_abcdef1234567890",
    );
  });

  it("rejects slugs missing the prefix", () => {
    expect(() => publicSlugSchema.parse("abcdef1234567890ab")).toThrow();
  });

  it("rejects slugs with too-short tokens", () => {
    expect(() => publicSlugSchema.parse("cmp_short")).toThrow();
  });
});

describe("annotationDTOSchema", () => {
  it("accepts a complete annotation", () => {
    expect(() => annotationDTOSchema.parse(validAnnotation)).not.toThrow();
  });

  it("rejects offsetEnd < offsetStart", () => {
    expect(() =>
      annotationDTOSchema.parse({
        ...validAnnotation,
        span: { ...validAnnotation.span, offsetStart: 12, offsetEnd: 5 },
      }),
    ).toThrow();
  });

  it("rejects compression text longer than the configured maximum", () => {
    expect(() =>
      annotationDTOSchema.parse({
        ...validAnnotation,
        compressionText: "x".repeat(limits.compressionTextMaxChars + 1),
      }),
    ).toThrow();
  });

  it("accepts a null preceding user message snapshot", () => {
    expect(() =>
      annotationDTOSchema.parse({
        ...validAnnotation,
        capturedPrecedingUserMessageText: null,
      }),
    ).not.toThrow();
  });

  it("rejects unknown anchor source values", () => {
    expect(() =>
      annotationDTOSchema.parse({
        ...validAnnotation,
        span: { ...validAnnotation.span, source: "bogus" },
      }),
    ).toThrow();
  });
});

describe("sessionSnapshotDTOSchema", () => {
  it("requires at least one annotation", () => {
    expect(() =>
      sessionSnapshotDTOSchema.parse({
        metadata: validMetadata,
        annotations: [],
      }),
    ).toThrow();
  });

  it("rejects annotation counts above the cap", () => {
    expect(() =>
      sessionSnapshotDTOSchema.parse({
        metadata: validMetadata,
        annotations: Array.from(
          { length: limits.maxAnnotationsPerSession + 1 },
          () => validAnnotation,
        ),
      }),
    ).toThrow();
  });

  it("accepts a valid snapshot at the cap boundary", () => {
    expect(() =>
      sessionSnapshotDTOSchema.parse({
        metadata: validMetadata,
        annotations: Array.from(
          { length: limits.maxAnnotationsPerSession },
          () => validAnnotation,
        ),
      }),
    ).not.toThrow();
  });
});
