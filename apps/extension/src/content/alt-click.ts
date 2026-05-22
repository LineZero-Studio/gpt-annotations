import type { AnnotationDTO } from "@chatgpt-compress/api-contract";
import {
  extractContextForClick,
  isInsideAssistantMessage,
} from "../lib/chatgpt-dom";
import type {
  CompressionContextPayload,
  ContentToWorker,
} from "../messaging/cs-sw";
import type { Anchor, ClickContext } from "../lib/chatgpt-dom";

/**
 * Story 06-02: capture Alt-clicks inside assistant messages, build the
 * compression context payload, and route it to the LLM pipeline via the
 * CS→SW port.
 *
 * Story 06-05 layer: before dispatching, check if the clicked span
 * already has a saved annotation. If yes, the caller's `onExisting`
 * handler re-opens the existing bubble instead of firing a duplicate
 * compression request.
 */

export interface AltClickFreshEvent {
  ev: MouseEvent;
  anchor: Anchor;
  context: ClickContext;
  requestId: string;
}

export interface AltClickExistingEvent {
  ev: MouseEvent;
  anchor: Anchor;
  annotation: AnnotationDTO;
}

export interface AltClickDispatcherDeps {
  /** Send to SW. Defaults to the real CS→SW client when omitted. */
  send: (message: ContentToWorker) => void;
  /** Returns a saved annotation that matches the clicked anchor (overlap check), or null. */
  lookupExistingAnnotation?: (anchor: Anchor) => AnnotationDTO | null;
  /** Called when an Alt-click hits a fresh span — bubble opens + start-compression already sent. */
  onCapture?: (event: AltClickFreshEvent) => void;
  /** Called when an Alt-click hits an existing annotation — no SW request is sent. */
  onExisting?: (event: AltClickExistingEvent) => void;
  /** Override for deterministic request IDs in tests. */
  requestIdFactory?: () => string;
}

export function startAltClickListener(
  deps: AltClickDispatcherDeps,
): () => void {
  const requestIdFactory =
    deps.requestIdFactory ??
    (() => `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`);

  function onClick(ev: MouseEvent): void {
    if (!ev.altKey) return;
    if (!isInsideAssistantMessage(ev.target as Node | null)) return;
    const context = extractContextForClick(ev);
    if (!context) return;
    if (!context.conversationId) return;

    // Intercept the page click only when we own the interaction — per
    // architecture.md "Page Interaction Architecture".
    ev.preventDefault();
    ev.stopPropagation();

    const existing = deps.lookupExistingAnnotation?.(context.anchor);
    if (existing) {
      deps.onExisting?.({ ev, anchor: context.anchor, annotation: existing });
      return;
    }

    const payload = buildPayload(context);
    if (!payload) return;
    const requestId = requestIdFactory();

    deps.send({
      type: "start-compression",
      requestId,
      payload,
    });

    deps.onCapture?.({
      ev,
      anchor: context.anchor,
      context,
      requestId,
    });
  }

  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}

function buildPayload(context: ClickContext): CompressionContextPayload | null {
  if (!context.conversationId) return null;
  return {
    conversationId: context.conversationId,
    parentMessageId: context.parentMessage.id,
    parentMessageText: context.parentMessage.text,
    precedingUserMessage: context.precedingUserMessage
      ? {
          messageId: context.precedingUserMessage.id,
          text: context.precedingUserMessage.text,
        }
      : null,
    clickedSpan: context.anchor.span,
  };
}
