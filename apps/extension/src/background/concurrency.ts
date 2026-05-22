import { uiDefaults } from "../../../../human/ui-defaults";

/**
 * Per-conversation in-flight cap + bounded queue. The pipeline asks the
 * controller whether a new request can start; if so, it runs immediately,
 * otherwise it either queues or is rejected if the queue is full.
 *
 * Per the spec (architecture.md / story 05-06):
 *  - Cap is human/ui-defaults.inflight.perSessionCap (default 1).
 *  - Queue cap is human/ui-defaults.inflight.queueMax.
 *  - Conversation switch drains the queue for the previous conversation.
 */

export type QueueReason = "duplicate" | "queue-full" | "queued";

export interface QueueDecision {
  decision: "run-now" | "queue" | "reject";
  reason: QueueReason;
}

interface ConvState {
  inFlight: number;
  queue: string[];
  inFlightRequestIds: Set<string>;
}

export class CompressionConcurrencyController {
  private readonly states = new Map<string, ConvState>();
  private readonly cap = uiDefaults.inflight.perSessionCap;
  private readonly queueMax = uiDefaults.inflight.queueMax;

  enqueue(
    conversationId: string,
    requestId: string,
  ): QueueDecision {
    const state = this.stateFor(conversationId);
    if (state.inFlightRequestIds.has(requestId)) {
      return { decision: "reject", reason: "duplicate" };
    }
    if (state.inFlight < this.cap) {
      state.inFlight += 1;
      state.inFlightRequestIds.add(requestId);
      return { decision: "run-now", reason: "queued" };
    }
    if (state.queue.length >= this.queueMax) {
      return { decision: "reject", reason: "queue-full" };
    }
    state.queue.push(requestId);
    return { decision: "queue", reason: "queued" };
  }

  /**
   * Signal that an in-flight request finished. Returns the next queued
   * requestId for the conversation if any, with the in-flight slot now
   * promoted to it. Caller should then run that request.
   */
  release(conversationId: string, requestId: string): string | null {
    const state = this.states.get(conversationId);
    if (!state) return null;
    if (state.inFlightRequestIds.has(requestId)) {
      state.inFlightRequestIds.delete(requestId);
      state.inFlight = Math.max(0, state.inFlight - 1);
    }
    const next = state.queue.shift();
    if (next != null) {
      state.inFlight += 1;
      state.inFlightRequestIds.add(next);
      return next;
    }
    if (state.inFlight === 0 && state.queue.length === 0) {
      this.states.delete(conversationId);
    }
    return null;
  }

  /**
   * Drop all queued requests for a conversation and forget any in-flight
   * tracking for it. Returns the list of dropped requestIds (queued only;
   * in-flight requests must be aborted separately via AbortController).
   */
  drainConversation(conversationId: string): string[] {
    const state = this.states.get(conversationId);
    if (!state) return [];
    const dropped = [...state.queue];
    this.states.delete(conversationId);
    return dropped;
  }

  inFlightCountFor(conversationId: string): number {
    return this.states.get(conversationId)?.inFlight ?? 0;
  }

  queuedFor(conversationId: string): readonly string[] {
    return this.states.get(conversationId)?.queue ?? [];
  }

  private stateFor(conversationId: string): ConvState {
    let state = this.states.get(conversationId);
    if (!state) {
      state = { inFlight: 0, queue: [], inFlightRequestIds: new Set() };
      this.states.set(conversationId, state);
    }
    return state;
  }
}
