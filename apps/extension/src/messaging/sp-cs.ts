import type { AnnotationDTO } from "@chatgpt-compress/api-contract";

/**
 * Side panel <-> content script port vocabulary.
 *
 * The side panel opens this port via chrome.tabs.connect when the active
 * tab is on chatgpt.com. The content script accepts it via
 * chrome.runtime.onConnect and tracks the port per-tab.
 *
 * Real route handlers (e.g. the sidebar selection scroll-to-mount in
 * story 06-06) attach to these message types.
 */

export const SP_CS_PORT_NAME = "compress:sp-cs" as const;

export type SidePanelToContent =
  | { type: "ping" }
  | { type: "sidebar-selection-request"; annotationId: string };

export type ContentToSidePanel =
  | { type: "pong" }
  | {
      type: "active-conversation-changed";
      conversationId: string | null;
      url: string;
    }
  | {
      type: "annotations-changed";
      conversationId: string;
      annotations: AnnotationDTO[];
    }
  | {
      type: "anchor-matching-result";
      conversationId: string;
      annotationId: string;
      status: "matched" | "queued-for-mount" | "needs-attention";
    }
  | {
      type: "adapter-health";
      ok: boolean;
      failingChecks: string[];
    };
