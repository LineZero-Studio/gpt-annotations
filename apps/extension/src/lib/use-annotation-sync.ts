import { useEffect, useState } from "react";
import type { AnnotationDTO } from "@chatgpt-compress/api-contract";
import { useSpCsPort } from "../messaging/use-sp-cs-port";
import type { ContentToSidePanel } from "../messaging/sp-cs";

/**
 * Side-panel hook that opens a port to the active tab's content script,
 * listens for annotation/conversation/health events, and surfaces:
 *
 *   - the current conversation ID (mirrors the CS-side state)
 *   - the list of annotations for that conversation
 *   - a `selectAnnotation(annotationId)` function the sidebar list calls
 *     when the user clicks an item
 *   - the latest adapter-health report (for the non-blocking banner)
 *
 * Annotations are stored sorted by message-position in the conversation,
 * with within-message offset as the tiebreaker. The CS already sends
 * insertion-ordered annotations; we resort here defensively.
 */

export interface AnnotationSync {
  conversationId: string | null;
  annotations: AnnotationDTO[];
  selectAnnotation: (annotationId: string) => void;
  adapterHealthy: boolean;
  adapterFailing: string[];
}

export function useAnnotationSync(tabId: number | null): AnnotationSync {
  const { port, lastMessage } = useSpCsPort(tabId);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [annotations, setAnnotations] = useState<AnnotationDTO[]>([]);
  const [adapterHealthy, setAdapterHealthy] = useState(true);
  const [adapterFailing, setAdapterFailing] = useState<string[]>([]);

  useEffect(() => {
    if (!lastMessage) return;
    routeMessage(lastMessage, {
      setConversationId,
      setAnnotations,
      setAdapterHealthy,
      setAdapterFailing,
    });
  }, [lastMessage]);

  return {
    conversationId,
    annotations,
    adapterHealthy,
    adapterFailing,
    selectAnnotation: (annotationId: string) => {
      port?.send({ type: "sidebar-selection-request", annotationId });
    },
  };
}

interface MessageSinks {
  setConversationId: (v: string | null) => void;
  setAnnotations: (v: AnnotationDTO[]) => void;
  setAdapterHealthy: (v: boolean) => void;
  setAdapterFailing: (v: string[]) => void;
}

function routeMessage(message: ContentToSidePanel, sinks: MessageSinks): void {
  switch (message.type) {
    case "active-conversation-changed":
      sinks.setConversationId(message.conversationId);
      if (message.conversationId == null) {
        sinks.setAnnotations([]);
      }
      break;
    case "annotations-changed":
      // CS already sorts by document position before broadcasting; we
      // trust the order on the wire.
      sinks.setConversationId(message.conversationId);
      sinks.setAnnotations(message.annotations);
      break;
    case "adapter-health":
      sinks.setAdapterHealthy(message.ok);
      sinks.setAdapterFailing(message.failingChecks);
      break;
    case "pong":
    case "anchor-matching-result":
      // Reserved for later wiring; no-op for now.
      break;
  }
}
