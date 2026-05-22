import {
  adapterHealthCheck,
  extractContextForClick,
  findAllAssistantMessageContainers,
  findAllMessageContainers,
  findScrollContainer,
  getConversationIdFromUrl,
  walkSubregionForHighlight,
} from "./extractor";
import {
  captureFixture,
  copyFixtureToClipboard,
  downloadFixture,
} from "./fixture-capture";

type AltClickListener = (
  result: ReturnType<typeof extractContextForClick>,
  ev: MouseEvent,
) => void;

declare global {
  interface Window {
    __compress?: CompressApi;
  }
}

type CompressApi = {
  version: string;
  health(): ReturnType<typeof adapterHealthCheck>;
  list(): { conversationId: string | null; messages: number; assistant: number };
  conversationId(): string | null;
  scrollContainer(): HTMLElement | null;
  startAltListener(cb?: AltClickListener): () => void;
  stopAltListener(): void;
  highlightUnderCursor(enable?: boolean): void;
  captureFixture: typeof captureFixture;
  copyFixtureToClipboard: typeof copyFixtureToClipboard;
  downloadFixture: typeof downloadFixture;
};

const VERSION = "spike.0.1.0";

let altListener: ((ev: MouseEvent) => void) | null = null;
let altListenerCb: AltClickListener | null = null;
let highlightLayer: HTMLDivElement | null = null;
let highlightEnabled = false;
let lastHighlightedEl: HTMLElement | null = null;

function api(): CompressApi {
  return {
    version: VERSION,

    health() {
      const r = adapterHealthCheck();
      // eslint-disable-next-line no-console
      console.group(`[compress-spike] adapter health: ${r.ok ? "ok" : "FAIL"}`);
      for (const [k, v] of Object.entries(r.details)) {
        // eslint-disable-next-line no-console
        console.log(`  ${v.ok ? "✓" : "✗"} ${k}${v.note ? ` — ${v.note}` : ""}`);
      }
      // eslint-disable-next-line no-console
      console.groupEnd();
      return r;
    },

    list() {
      return {
        conversationId: getConversationIdFromUrl(window.location.href),
        messages: findAllMessageContainers().length,
        assistant: findAllAssistantMessageContainers().length,
      };
    },

    conversationId() {
      return getConversationIdFromUrl(window.location.href);
    },

    scrollContainer() {
      return findScrollContainer();
    },

    startAltListener(cb) {
      if (altListener) {
        // eslint-disable-next-line no-console
        console.warn("[compress-spike] alt-listener already running; replacing callback");
        altListenerCb = cb ?? defaultAltCallback;
        return () => api().stopAltListener();
      }
      altListenerCb = cb ?? defaultAltCallback;
      altListener = (ev: MouseEvent) => {
        if (!ev.altKey) return;
        const r = extractContextForClick(ev);
        if (r) {
          ev.preventDefault();
          ev.stopPropagation();
        }
        altListenerCb?.(r, ev);
      };
      document.addEventListener("click", altListener, true);
      // eslint-disable-next-line no-console
      console.info(
        "[compress-spike] alt-click listener active. Hold Alt and click inside an assistant message.",
      );
      return () => api().stopAltListener();
    },

    stopAltListener() {
      if (altListener) {
        document.removeEventListener("click", altListener, true);
        altListener = null;
        altListenerCb = null;
        // eslint-disable-next-line no-console
        console.info("[compress-spike] alt-click listener stopped.");
      }
    },

    highlightUnderCursor(enable = true) {
      highlightEnabled = enable;
      ensureHighlightLayer();
      if (!enable) {
        clearHighlight();
        // eslint-disable-next-line no-console
        console.info("[compress-spike] highlight disabled.");
      } else {
        // eslint-disable-next-line no-console
        console.info(
          "[compress-spike] highlight enabled. Hold Alt and move the cursor over an assistant message.",
        );
      }
    },

    captureFixture,
    copyFixtureToClipboard,
    downloadFixture,
  };
}

function defaultAltCallback(
  result: ReturnType<typeof extractContextForClick>,
  ev: MouseEvent,
): void {
  if (!result) {
    // eslint-disable-next-line no-console
    console.warn("[compress-spike] alt-click ignored — not inside an assistant message", {
      target: ev.target,
    });
    return;
  }
  // eslint-disable-next-line no-console
  console.group("[compress-spike] alt-click captured");
  // eslint-disable-next-line no-console
  console.log("anchor:", result.anchor);
  // eslint-disable-next-line no-console
  console.log("context:", result.context);
  // eslint-disable-next-line no-console
  console.groupEnd();
}

function ensureHighlightLayer(): void {
  if (highlightLayer && highlightLayer.isConnected) return;
  if (highlightLayer) highlightLayer.remove();
  const layer = document.createElement("div");
  layer.setAttribute("data-compress-spike-highlight", "true");
  Object.assign(layer.style, {
    position: "fixed",
    pointerEvents: "none",
    inset: "0",
    zIndex: "2147483646",
  } as CSSStyleDeclaration);
  document.body.appendChild(layer);
  highlightLayer = layer;
  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("keyup", onKeyUp);
}

function onMouseMove(ev: MouseEvent): void {
  if (!highlightEnabled || !ev.altKey) {
    clearHighlight();
    return;
  }
  const node = document.elementFromPoint(ev.clientX, ev.clientY);
  const hit = walkSubregionForHighlight(node);
  if (!hit) {
    clearHighlight();
    return;
  }
  if (hit.element === lastHighlightedEl) return;
  drawHighlight(hit.rect);
  lastHighlightedEl = hit.element;
}

function onKeyUp(ev: KeyboardEvent): void {
  if (ev.key === "Alt") clearHighlight();
}

function drawHighlight(rect: DOMRect): void {
  if (!highlightLayer) return;
  highlightLayer.replaceChildren();
  const box = document.createElement("div");
  Object.assign(box.style, {
    position: "absolute",
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    border: "2px solid rgba(80, 140, 255, 0.9)",
    background: "rgba(80, 140, 255, 0.12)",
    borderRadius: "4px",
    boxSizing: "border-box",
  } as CSSStyleDeclaration);
  highlightLayer.appendChild(box);
}

function clearHighlight(): void {
  if (highlightLayer) highlightLayer.replaceChildren();
  lastHighlightedEl = null;
}

// Install on window so the user can interact via DevTools.
window.__compress = api();
// eslint-disable-next-line no-console
console.info(
  `[compress-spike] ${VERSION} installed. Try: __compress.health(), __compress.list(), __compress.highlightUnderCursor(), __compress.startAltListener()`,
);
