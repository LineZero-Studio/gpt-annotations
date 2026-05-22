import type { AnnotationDTO } from "@chatgpt-compress/api-contract";
import { uiDefaults } from "../../../../human/ui-defaults";
import {
  findMessageContainerByMessageId,
  resolveRangeFromAnchor,
} from "../lib/chatgpt-dom";
import { anchorKey, type AnnotationStore } from "./annotation-store";
import { scrollToMountForMessage } from "./scroll-to-mount";

/**
 * Story 06-06 + 06-09: a sidebar item click sends a
 * `sidebar-selection-request` over the SP↔CS port. The content script
 * scrolls the conversation to the anchored message — using MutationObserver-
 * backed scroll-to-mount when the message is virtualized off-screen —
 * then re-opens the bubble in complete state.
 *
 * Returns true when the annotation was located + bubble opened; false
 * when the message couldn't be brought back into the DOM within the
 * configured timeout. The needs-attention UI surface for the latter is
 * a follow-up.
 */
export async function handleSidebarSelection(
  store: AnnotationStore,
  annotationId: string,
): Promise<boolean> {
  const annotation = lookupAnnotationByKey(store, annotationId);
  if (!annotation) return false;

  let message = findMessageContainerByMessageId(annotation.messageId);
  if (!message) {
    message = await scrollToMountForMessage(annotation.messageId, {
      timeoutMs: uiDefaults.scrollToMount.timeoutMs,
    });
  }
  if (!message) {
    // Mark as needs-attention for the future UI surface; for now we
    // silently fail. The user can click again after manually scrolling.
    return false;
  }

  const range = resolveRangeFromAnchor(message, annotation.span);
  // Scroll to the message — keeps the entire annotated subregion visible
  // and avoids edge-case Range.scrollIntoView quirks across browsers.
  message.scrollIntoView({ behavior: "smooth", block: "center" });

  // Position the re-opened bubble near the top-right corner of the
  // anchored range (falling back to the whole message when the range
  // can't resolve).
  const rect = range
    ? range.getBoundingClientRect()
    : message.getBoundingClientRect();
  const x = rect.right;
  const y = rect.top;

  store.openExistingAnnotation({
    annotation,
    anchorPoint: { x, y },
  });
  return true;
}

function lookupAnnotationByKey(
  store: AnnotationStore,
  key: string,
): AnnotationDTO | null {
  for (const a of Object.values(store.getState().annotations)) {
    const k = anchorKey({ messageId: a.messageId, span: a.span });
    if (k === key) return a;
  }
  return null;
}
