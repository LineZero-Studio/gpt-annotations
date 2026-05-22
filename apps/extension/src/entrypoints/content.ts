import type { AnnotationDTO } from "@chatgpt-compress/api-contract";
import { ensureOverlay } from "../content/overlay";
import {
  emitToSidePanel,
  onSidePanelMessage,
  startSpCsHost,
} from "../content/sp-cs-host";
import { startCsSwClient } from "../content/cs-sw-port";
import { runAndReportHealthCheck } from "../content/adapter-health-monitor";
import { installConversationSwitchDetector } from "../content/conversation-switch";
import { startAltHighlight } from "../content/alt-highlight";
import { startAltClickListener } from "../content/alt-click";
import { AnnotationStore } from "../content/annotation-store";
import { handleSidebarSelection } from "../content/sidebar-selection";
import { mountOverlayUi } from "../content/ui/mount";
import {
  findAllMessageContainers,
  getMessageIdFromContainer,
} from "../lib/chatgpt-dom";

/**
 * Content script scoped to chatgpt.com.
 *
 * Layered wiring:
 *   - Shadow DOM overlay (03-03)
 *   - SP↔CS port host (03-05)
 *   - CS↔SW keep-alive client (03-06)
 *   - Adapter health monitor (04-03)
 *   - Conversation switch detector (04-04)
 *   - Alt-key hover highlight (06-01)
 *   - Alt-click → start-compression / open existing (06-02 + 06-05)
 *   - Annotation store + React overlay UI (06-04 bubble + 06-05 pins)
 *
 * Regenerate (06-07), delete (06-08), and virtualization (06-09) extend
 * the same store.
 */

export default defineContentScript({
  matches: ["https://chatgpt.com/*"],
  runAt: "document_idle",
  main() {
    const overlay = ensureOverlay();
    const store = new AnnotationStore();

    startSpCsHost();
    const csSw = startCsSwClient();
    startAltHighlight(overlay);

    // Broadcast annotation changes to the side panel. Re-fires whenever
    // the store's annotations map identity changes (saveAnnotation,
    // completeRequest, removeAnnotation, setConversationId reset).
    let lastBroadcastAnnotations:
      | ReturnType<AnnotationStore["getState"]>["annotations"]
      | null = null;
    let lastBroadcastConversation: string | null = null;
    store.subscribe(() => {
      const state = store.getState();
      if (
        state.annotations === lastBroadcastAnnotations &&
        state.conversationId === lastBroadcastConversation
      ) {
        return;
      }
      lastBroadcastAnnotations = state.annotations;
      lastBroadcastConversation = state.conversationId;
      if (state.conversationId == null) return;
      emitToSidePanel({
        type: "annotations-changed",
        conversationId: state.conversationId,
        annotations: sortByConversationPosition(Object.values(state.annotations)),
      });
    });

    const ui = mountOverlayUi(overlay, {
      store,
      onCloseBubble: () => {
        const bubble = store.getState().bubble;
        if (bubble?.kind === "streaming") {
          csSw.send({
            type: "cancel-compression",
            requestId: bubble.requestId,
          });
        }
        store.closeBubble();
      },
      onCancel: (requestId) => {
        csSw.send({ type: "cancel-compression", requestId });
        store.closeBubble();
      },
      onOpenAnnotation: (annotation, x, y) => {
        store.openExistingAnnotation({
          annotation,
          anchorPoint: { x, y },
        });
      },
      onRegenerate: () => {
        const newRequestId = makeRequestId();
        const result = store.restartBubble(newRequestId);
        if (!result) return;
        csSw.send({
          type: "start-compression",
          requestId: newRequestId,
          payload: result.payload,
        });
      },
      onRetry: () => {
        const newRequestId = makeRequestId();
        const result = store.restartBubble(newRequestId);
        if (!result) return;
        csSw.send({
          type: "start-compression",
          requestId: newRequestId,
          payload: result.payload,
        });
      },
      onDelete: () => {
        // Browser confirm() is the MVP confirmation per implementation.md.
        // Replaced by a Radix Alert dialog later if/when the bubble UX
        // gets a polish pass.
        if (!window.confirm("Delete this compression?")) return;
        store.deleteCurrentAnnotation();
      },
    });

    csSw.onMessage((message) => {
      switch (message.type) {
        case "chunk":
          store.appendChunk(message.requestId, message.delta);
          break;
        case "complete":
          store.completeRequest(
            message.requestId,
            message.text,
            message.metadata,
          );
          break;
        case "error":
          store.failRequest(
            message.requestId,
            message.classification,
            message.message,
            message.retryAfterMs,
          );
          break;
        case "inflight-status":
          // Side-panel reconciliation hooks in here later.
          break;
      }
    });

    // Handle sidebar selection requests from the side panel.
    onSidePanelMessage((message) => {
      if (message.type === "sidebar-selection-request") {
        void handleSidebarSelection(store, message.annotationId);
      }
    });

    startAltClickListener({
      send: (message) => csSw.send(message),
      lookupExistingAnnotation: (anchor) =>
        store.findOverlappingAnnotation(anchor),
      onExisting: ({ ev, annotation }) => {
        store.openExistingAnnotation({
          annotation,
          anchorPoint: { x: ev.clientX, y: ev.clientY },
        });
      },
      onCapture: ({ ev, anchor, requestId, context }) => {
        if (!context.conversationId) return;
        store.openBubble({
          requestId,
          conversationId: context.conversationId,
          anchor,
          anchorPoint: { x: ev.clientX, y: ev.clientY },
          capturedParentMessageText: context.parentMessage.text,
          capturedPrecedingUserMessageText:
            context.precedingUserMessage?.text ?? null,
        });
      },
    });

    runAndReportHealthCheck();

    const detector = installConversationSwitchDetector();
    store.setConversationId(detector.current().conversationId);
    detector.onChange((event) => {
      store.setConversationId(event.conversationId);
      emitToSidePanel({
        type: "active-conversation-changed",
        conversationId: event.conversationId,
        url: event.url,
      });
      runAndReportHealthCheck();
    });

    // Keep the mount handle alive for the page lifetime.
    void ui;
  },
});

/**
 * Sort annotations by their owning message's document order, then by
 * within-message offset. Pinned to the current DOM at call time — the
 * side panel sees annotations in the same order as they appear on the page.
 */
function sortByConversationPosition(
  annotations: AnnotationDTO[],
): AnnotationDTO[] {
  const ordinalByMessageId = new Map<string, number>();
  findAllMessageContainers().forEach((el, index) => {
    const id = getMessageIdFromContainer(el);
    if (id != null) ordinalByMessageId.set(id, index);
  });
  return [...annotations].sort((a, b) => {
    const oa = ordinalByMessageId.get(a.messageId) ?? Number.MAX_SAFE_INTEGER;
    const ob = ordinalByMessageId.get(b.messageId) ?? Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    return a.span.offsetStart - b.span.offsetStart;
  });
}

function makeRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
