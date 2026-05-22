import { describe, expect, it } from "vitest";
import { CompressionConcurrencyController } from "./concurrency";

describe("CompressionConcurrencyController", () => {
  it("runs the first request immediately and queues a second", () => {
    const c = new CompressionConcurrencyController();
    expect(c.enqueue("conv1", "req1")).toEqual({
      decision: "run-now",
      reason: "queued",
    });
    expect(c.enqueue("conv1", "req2")).toEqual({
      decision: "queue",
      reason: "queued",
    });
  });

  it("isolates conversations from each other", () => {
    const c = new CompressionConcurrencyController();
    c.enqueue("convA", "req1");
    expect(c.enqueue("convB", "req2")).toEqual({
      decision: "run-now",
      reason: "queued",
    });
  });

  it("rejects duplicate requestIds in the same conversation", () => {
    const c = new CompressionConcurrencyController();
    c.enqueue("conv1", "req1");
    expect(c.enqueue("conv1", "req1")).toEqual({
      decision: "reject",
      reason: "duplicate",
    });
  });

  it("rejects when the queue is at capacity", () => {
    const c = new CompressionConcurrencyController();
    c.enqueue("conv1", "req-running");
    // queueMax is 4 per human/ui-defaults
    c.enqueue("conv1", "q1");
    c.enqueue("conv1", "q2");
    c.enqueue("conv1", "q3");
    c.enqueue("conv1", "q4");
    expect(c.enqueue("conv1", "q5")).toEqual({
      decision: "reject",
      reason: "queue-full",
    });
  });

  it("release promotes the next queued request", () => {
    const c = new CompressionConcurrencyController();
    c.enqueue("conv1", "req1");
    c.enqueue("conv1", "req2");
    expect(c.release("conv1", "req1")).toBe("req2");
  });

  it("release returns null when nothing is queued", () => {
    const c = new CompressionConcurrencyController();
    c.enqueue("conv1", "req1");
    expect(c.release("conv1", "req1")).toBeNull();
  });

  it("drainConversation returns all queued requestIds and clears state", () => {
    const c = new CompressionConcurrencyController();
    c.enqueue("conv1", "running");
    c.enqueue("conv1", "q1");
    c.enqueue("conv1", "q2");
    expect(c.drainConversation("conv1")).toEqual(["q1", "q2"]);
    // After drain, a new request runs immediately again.
    expect(c.enqueue("conv1", "fresh")).toEqual({
      decision: "run-now",
      reason: "queued",
    });
  });
});
