/**
 * Content script <-> service worker port vocabulary.
 *
 * The content script opens this port on load via chrome.runtime.connect.
 * The service worker accepts it via chrome.runtime.onConnect.
 *
 * Two responsibilities:
 *   1. Keep the service worker awake during LLM streams (long-lived port
 *      is enough — no heartbeat needed).
 *   2. Carry compression requests and stream events, plus an in-flight
 *      status query for the side panel to reconcile after re-opening.
 *
 * Story 03-06 wires the port. The streaming pipeline that actually fills
 * these messages lives in epic 05.
 */

export const CS_SW_PORT_NAME = "compress:cs-sw" as const;

export interface CompressionContextPayload {
  conversationId: string;
  parentMessageId: string;
  parentMessageText: string;
  precedingUserMessage: {
    messageId: string;
    text: string;
  } | null;
  clickedSpan: {
    offsetStart: number;
    offsetEnd: number;
    text: string;
    source: "markdown" | "plain";
  };
}

export interface GenerationMetadata {
  model: string;
  promptVersion: string;
  generatedAt: string;
  truncated?: boolean;
}

export type ErrorClassification =
  | "missing-key"
  | "rate-limited"
  | "quota"
  | "network"
  | "other";

export type ContentToWorker =
  | {
      type: "start-compression";
      requestId: string;
      payload: CompressionContextPayload;
    }
  | { type: "cancel-compression"; requestId: string }
  | { type: "inflight-status-query" };

export type WorkerToContent =
  | { type: "chunk"; requestId: string; delta: string }
  | {
      type: "complete";
      requestId: string;
      text: string;
      metadata: GenerationMetadata;
    }
  | {
      type: "error";
      requestId: string;
      classification: ErrorClassification;
      message: string;
      retryAfterMs?: number;
    }
  | {
      type: "inflight-status";
      requests: Array<{
        requestId: string;
        status: "in-flight" | "complete" | "error";
      }>;
    };
