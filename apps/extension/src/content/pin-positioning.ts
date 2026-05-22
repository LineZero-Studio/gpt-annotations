import type { AnnotationDTO } from "@chatgpt-compress/api-contract";
import {
  findMessageContainerByMessageId,
  resolveRangeFromAnchor,
} from "../lib/chatgpt-dom";

/**
 * Compute the on-screen position of a pin for a given annotation. Returns
 * null when the message isn't mounted in the DOM (virtualized off-screen,
 * or anchor lost). Positions are viewport-relative (`position: fixed`).
 *
 * Placement: top-right edge of the resolved range's bounding rect, with
 * the configured edgeOffset, plus any per-annotation pin override.
 */
export interface PinPosition {
  left: number;
  top: number;
  visible: boolean;
}

export interface PinPlacementOverride {
  dx: number;
  dy: number;
}

export function computePinPosition(
  annotation: AnnotationDTO,
  edgeOffset: number,
  pinSize: number,
  override: PinPlacementOverride | null = null,
): PinPosition | null {
  const message = findMessageContainerByMessageId(annotation.messageId);
  if (!message) return null;
  const range = resolveRangeFromAnchor(message, annotation.span);
  if (!range) return null;
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;

  // Anchor at top-right with the pin's right edge sitting `edgeOffset`
  // pixels to the right of the range. This keeps the pin in the right
  // gutter where ChatGPT typically has whitespace.
  const baseLeft = rect.right + edgeOffset;
  const baseTop = rect.top - pinSize / 2;
  const left = baseLeft + (override?.dx ?? 0);
  const top = baseTop + (override?.dy ?? 0);

  const visible =
    rect.bottom > 0 &&
    rect.top < (typeof window !== "undefined" ? window.innerHeight : 0);

  return { left, top, visible };
}
