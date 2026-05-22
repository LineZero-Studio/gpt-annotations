import { describe, expect, it } from "vitest";
import { anchorsOverlap } from "./adapter";
import type { Anchor } from "./types";

function anchor(
  messageId: string,
  offsetStart: number,
  offsetEnd: number,
  source: "markdown" | "plain" = "markdown",
): Anchor {
  return {
    messageId,
    span: {
      offsetStart,
      offsetEnd,
      text: "x".repeat(offsetEnd - offsetStart),
      source,
    },
  };
}

describe("anchorsOverlap", () => {
  it("returns false for different messageIds", () => {
    expect(anchorsOverlap(anchor("m1", 0, 10), anchor("m2", 0, 10))).toBe(
      false,
    );
  });

  it("returns false for different anchor sources", () => {
    expect(
      anchorsOverlap(
        anchor("m1", 0, 10, "markdown"),
        anchor("m1", 0, 10, "plain"),
      ),
    ).toBe(false);
  });

  it("returns true when one fully contains the other", () => {
    expect(anchorsOverlap(anchor("m1", 0, 100), anchor("m1", 10, 30))).toBe(
      true,
    );
  });

  it("returns true for identical spans", () => {
    expect(anchorsOverlap(anchor("m1", 0, 50), anchor("m1", 0, 50))).toBe(
      true,
    );
  });

  it("returns false for non-overlapping spans", () => {
    expect(anchorsOverlap(anchor("m1", 0, 10), anchor("m1", 20, 30))).toBe(
      false,
    );
  });

  it("returns false when overlap is below the default threshold (0.5)", () => {
    // a = [0,10] (len 10); b = [8,18] (len 10); overlap = 2 → 2/10 = 0.2
    expect(anchorsOverlap(anchor("m1", 0, 10), anchor("m1", 8, 18))).toBe(
      false,
    );
  });

  it("returns true when overlap meets the threshold (0.5)", () => {
    // a = [0,10] (len 10); b = [5,15] (len 10); overlap = 5 → 5/10 = 0.5
    expect(anchorsOverlap(anchor("m1", 0, 10), anchor("m1", 5, 15))).toBe(
      true,
    );
  });
});
