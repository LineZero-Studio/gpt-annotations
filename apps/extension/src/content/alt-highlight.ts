import { uiDefaults } from "../../../../human/ui-defaults";
import { walkSubregionForHighlight } from "../lib/chatgpt-dom";
import type { OverlayRoot } from "./overlay";

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Story 06-01: while the user holds Alt, outline the assistant-message
 * subregion under the cursor. Suppressed outside assistant messages.
 *
 * The highlight lives in the overlay's SVG layer so it doesn't trigger
 * pointer events on the page or get clobbered by page CSS.
 */
export function startAltHighlight(overlay: OverlayRoot): () => void {
  const doc = overlay.host.ownerDocument!;
  let altDown = false;
  let lastTarget: HTMLElement | null = null;
  let lastClientX = 0;
  let lastClientY = 0;
  let throttleHandle: number | null = null;

  const rect = createHighlightRect(doc);
  overlay.svgLayer.appendChild(rect);
  setRectVisible(rect, false);

  function onKeyDown(ev: KeyboardEvent): void {
    if (!ev.altKey) return;
    if (altDown) return;
    altDown = true;
    updateHighlight();
  }

  function onKeyUp(ev: KeyboardEvent): void {
    if (ev.key === "Alt" || !ev.altKey) {
      altDown = false;
      clearHighlight();
    }
  }

  function onBlur(): void {
    altDown = false;
    clearHighlight();
  }

  function onMouseMove(ev: MouseEvent): void {
    lastClientX = ev.clientX;
    lastClientY = ev.clientY;
    if (!altDown && !ev.altKey) {
      if (lastTarget) clearHighlight();
      return;
    }
    altDown = true;
    scheduleUpdate();
  }

  function scheduleUpdate(): void {
    if (throttleHandle != null) return;
    throttleHandle = window.setTimeout(() => {
      throttleHandle = null;
      updateHighlight();
    }, uiDefaults.highlight.mousemoveThrottleMs);
  }

  function updateHighlight(): void {
    const node = doc.elementFromPoint(lastClientX, lastClientY);
    const hit = walkSubregionForHighlight(node);
    if (!hit) {
      if (lastTarget) clearHighlight();
      return;
    }
    if (hit.element === lastTarget) {
      // Element unchanged — still update rect in case it moved (e.g.,
      // ChatGPT re-rendered the message during streaming).
      drawRect(rect, hit.rect);
      return;
    }
    lastTarget = hit.element;
    drawRect(rect, hit.rect);
    setRectVisible(rect, true);
  }

  function clearHighlight(): void {
    lastTarget = null;
    setRectVisible(rect, false);
  }

  doc.addEventListener("keydown", onKeyDown, true);
  doc.addEventListener("keyup", onKeyUp, true);
  doc.defaultView?.addEventListener("blur", onBlur);
  doc.addEventListener("mousemove", onMouseMove, { passive: true });

  return () => {
    doc.removeEventListener("keydown", onKeyDown, true);
    doc.removeEventListener("keyup", onKeyUp, true);
    doc.defaultView?.removeEventListener("blur", onBlur);
    doc.removeEventListener("mousemove", onMouseMove);
    if (throttleHandle != null) window.clearTimeout(throttleHandle);
    rect.remove();
  };
}

function createHighlightRect(doc: Document): SVGRectElement {
  const r = doc.createElementNS(SVG_NS, "rect") as SVGRectElement;
  r.setAttribute("rx", "4");
  r.setAttribute("ry", "4");
  r.setAttribute("fill", "var(--compress-highlight-fill)");
  r.setAttribute("stroke", "var(--compress-highlight-border)");
  r.setAttribute("stroke-width", "2");
  r.setAttribute("pointer-events", "none");
  return r;
}

function setRectVisible(rect: SVGRectElement, visible: boolean): void {
  rect.style.opacity = visible ? "1" : "0";
}

function drawRect(rect: SVGRectElement, box: DOMRect): void {
  rect.setAttribute("x", String(box.left));
  rect.setAttribute("y", String(box.top));
  rect.setAttribute("width", String(Math.max(0, box.width)));
  rect.setAttribute("height", String(Math.max(0, box.height)));
}
