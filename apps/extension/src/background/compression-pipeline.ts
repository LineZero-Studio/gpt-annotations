import type {
  CompressionContextPayload,
  ContentToWorker,
  ErrorClassification,
  WorkerToContent,
} from "../messaging/cs-sw";
import {
  onContentMessage,
  sendToContent,
} from "./cs-sw-host";
import { MissingApiKeyError } from "./anthropic-client";
import {
  BuiltinUnavailableError,
  NoProviderError,
  streamCompression,
  type StreamDeps,
} from "./compression-provider";
import { classifyAnthropicError } from "./error-classification";
import {
  CompressionConcurrencyController,
  type QueueDecision,
} from "./concurrency";
import {
  completeRecord,
  deleteRecord,
  failRecord,
  listRecords,
  startRecord,
} from "./inflight-recovery";

interface InFlightContext {
  requestId: string;
  conversationId: string;
  tabId: number;
  payload: CompressionContextPayload;
  abort: AbortController;
}

interface ParkedRequest {
  requestId: string;
  conversationId: string;
  tabId: number;
  payload: CompressionContextPayload;
}

export interface PipelineDeps {
  // Stream-time provider deps (Anthropic SDK stub, builtin overrides, etc).
  // Tests inject; production leaves empty.
  streamDeps?: StreamDeps;
  // Subscription registrar (defaults to the real CS<->SW host). Tests
  // inject a fake to drive messages without booting chrome.runtime ports.
  onContentMessage?: typeof onContentMessage;
  sendToContent?: typeof sendToContent;
}

export interface PipelineHandle {
  stop(): void;
  cancelAllForConversation(conversationId: string): void;
}

/**
 * The compression pipeline. Listens for start-compression / cancel-compression
 * / inflight-status-query events from content scripts, enforces per-conversation
 * concurrency, runs the streaming Anthropic call, and routes chunk/complete/error
 * events back. Persists state to chrome.storage.local so a side panel reopened
 * mid-stream can recover the result.
 */
export function startCompressionPipeline(
  deps: PipelineDeps = {},
): PipelineHandle {
  const onMessage = deps.onContentMessage ?? onContentMessage;
  const send = deps.sendToContent ?? sendToContent;
  const concurrency = new CompressionConcurrencyController();
  const inFlight = new Map<string, InFlightContext>();
  // Payloads for requests sitting in the concurrency queue. When release()
  // promotes one of them, we look up the payload here and run it.
  const parked = new Map<string, ParkedRequest>();

  const handleStart = async (
    message: Extract<ContentToWorker, { type: "start-compression" }>,
    tabId: number,
  ): Promise<void> => {
    const decision = concurrency.enqueue(
      message.payload.conversationId,
      message.requestId,
    );
    routeQueueDecision(message, decision, tabId, send);
    if (decision.decision === "run-now") {
      await runRequest(
        {
          requestId: message.requestId,
          conversationId: message.payload.conversationId,
          tabId,
          payload: message.payload,
        },
        deps.streamDeps,
        send,
        concurrency,
        inFlight,
        parked,
      );
      return;
    }
    if (decision.decision === "queue") {
      parked.set(message.requestId, {
        requestId: message.requestId,
        conversationId: message.payload.conversationId,
        tabId,
        payload: message.payload,
      });
    }
  };

  const handleCancel = (
    message: Extract<ContentToWorker, { type: "cancel-compression" }>,
  ): void => {
    const ctx = inFlight.get(message.requestId);
    if (ctx) {
      ctx.abort.abort();
      return;
    }
    // Queued? Drop the parked payload and ask the controller to release it.
    const park = parked.get(message.requestId);
    if (park) {
      parked.delete(message.requestId);
      concurrency.release(park.conversationId, message.requestId);
    }
  };

  const handleStatusQuery = async (tabId: number): Promise<void> => {
    const records = await listRecords();
    send(tabId, {
      type: "inflight-status",
      requests: records.map((r) => ({
        requestId: r.requestId,
        status: r.status === "in-flight" ? "in-flight" : r.status,
      })),
    });
  };

  const unsubscribe = onMessage(async (message, ctx) => {
    switch (message.type) {
      case "start-compression":
        await handleStart(message, ctx.tabId);
        break;
      case "cancel-compression":
        handleCancel(message);
        break;
      case "inflight-status-query":
        await handleStatusQuery(ctx.tabId);
        break;
    }
  });

  return {
    stop(): void {
      unsubscribe();
      for (const ctx of inFlight.values()) ctx.abort.abort();
      inFlight.clear();
      parked.clear();
    },
    cancelAllForConversation(conversationId: string): void {
      const dropped = concurrency.drainConversation(conversationId);
      for (const ctx of inFlight.values()) {
        if (ctx.conversationId === conversationId) ctx.abort.abort();
      }
      for (const requestId of dropped) {
        parked.delete(requestId);
        void deleteRecord(requestId);
      }
    },
  };
}

function routeQueueDecision(
  message: Extract<ContentToWorker, { type: "start-compression" }>,
  decision: QueueDecision,
  tabId: number,
  send: typeof sendToContent,
): void {
  if (decision.decision === "reject") {
    const classification: ErrorClassification = "other";
    const text =
      decision.reason === "queue-full"
        ? "Compression queue is full. Wait for in-flight requests to complete and try again."
        : "Duplicate compression request ignored.";
    send(tabId, {
      type: "error",
      requestId: message.requestId,
      classification,
      message: text,
    });
  }
}

async function runRequest(
  request: ParkedRequest,
  streamDeps: StreamDeps | undefined,
  send: typeof sendToContent,
  concurrency: CompressionConcurrencyController,
  inFlight: Map<string, InFlightContext>,
  parked: Map<string, ParkedRequest>,
): Promise<void> {
  const { requestId, conversationId, tabId, payload } = request;
  parked.delete(requestId);

  const abort = new AbortController();
  inFlight.set(requestId, {
    requestId,
    conversationId,
    tabId,
    payload,
    abort,
  });

  await startRecord(requestId, conversationId, payload);

  try {
    for await (const event of streamCompression(
      { payload, signal: abort.signal },
      streamDeps ?? {},
    )) {
      if (event.type === "chunk") {
        send(tabId, { type: "chunk", requestId, delta: event.delta });
      } else {
        send(tabId, {
          type: "complete",
          requestId,
          text: event.text,
          metadata: event.metadata,
        });
        await completeRecord(requestId, event.text, event.metadata);
      }
    }
  } catch (error) {
    if (abort.signal.aborted) {
      await deleteRecord(requestId);
    } else if (error instanceof MissingApiKeyError) {
      const msg: WorkerToContent = {
        type: "error",
        requestId,
        classification: "missing-key",
        message:
          "Anthropic API key is not set. Open extension options to add one.",
      };
      send(tabId, msg);
      await failRecord(requestId, "missing-key", msg.message);
    } else if (error instanceof NoProviderError) {
      const classification: ErrorClassification =
        error.reason === "preference-builtin-unavailable"
          ? "other"
          : "missing-key";
      const msg: WorkerToContent = {
        type: "error",
        requestId,
        classification,
        message: error.message,
      };
      send(tabId, msg);
      await failRecord(requestId, classification, msg.message);
    } else if (error instanceof BuiltinUnavailableError) {
      const msg: WorkerToContent = {
        type: "error",
        requestId,
        classification: "other",
        message: error.message,
      };
      send(tabId, msg);
      await failRecord(requestId, "other", msg.message);
    } else {
      const classified = classifyAnthropicError(error);
      const msg: WorkerToContent = {
        type: "error",
        requestId,
        classification: classified.classification,
        message: classified.message,
        ...(classified.retryAfterMs != null
          ? { retryAfterMs: classified.retryAfterMs }
          : {}),
      };
      send(tabId, msg);
      await failRecord(
        requestId,
        classified.classification,
        classified.message,
        classified.retryAfterMs,
      );
    }
  } finally {
    inFlight.delete(requestId);
    const next = concurrency.release(conversationId, requestId);
    if (next != null) {
      const parkedNext = parked.get(next);
      if (parkedNext) {
        // Fire-and-forget: the promoted request runs concurrently with
        // returning from this finally block. We do NOT await it because
        // chained awaits would serialize unrelated requests across tabs.
        void runRequest(
          parkedNext,
          streamDeps,
          send,
          concurrency,
          inFlight,
          parked,
        );
      }
    }
  }
}
