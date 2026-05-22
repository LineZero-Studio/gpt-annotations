import { SELECTORS, URL_PATTERNS, KNOWN_ROLES, type MessageRole } from "./selectors";
import type {
  Anchor,
  AnchorSpan,
  ContextPayload,
  HealthCheckResult,
  SubregionHit,
} from "./types";

export function getConversationIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const m = URL_PATTERNS.conversationPath.exec(u.pathname);
    return m?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * Behavior-based detection: find an actual message, then walk up to the
 * nearest ancestor that scrolls. Avoids class-name guessing, which proved
 * fragile during the spike (selectors like `[class*="conversation"]` matched
 * unrelated scrollers, e.g. the CodeMirror input area).
 */
export function findScrollContainer(root: ParentNode = document): HTMLElement | null {
  const firstMessage = root.querySelector(SELECTORS.messageContainer);
  if (!(firstMessage instanceof HTMLElement)) return null;
  let cur: HTMLElement | null = firstMessage.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const overflowY = style.overflowY;
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      cur.scrollHeight > cur.clientHeight
    ) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

export function findAllMessageContainers(root: ParentNode = document): HTMLElement[] {
  return Array.from(root.querySelectorAll(SELECTORS.messageContainer)).filter(
    (el): el is HTMLElement => el instanceof HTMLElement,
  );
}

export function findAllAssistantMessageContainers(root: ParentNode = document): HTMLElement[] {
  return findAllMessageContainers(root).filter(
    (el) => getMessageRoleFromContainer(el) === "assistant",
  );
}

export function getMessageIdFromContainer(el: HTMLElement): string | null {
  return el.getAttribute(SELECTORS.messageIdAttr);
}

export function getMessageRoleFromContainer(el: HTMLElement): MessageRole | null {
  const raw = el.getAttribute(SELECTORS.messageRoleAttr);
  return raw && (KNOWN_ROLES as readonly string[]).includes(raw)
    ? (raw as MessageRole)
    : null;
}

export function findMessageContainerByMessageId(
  id: string,
  root: ParentNode = document,
): HTMLElement | null {
  const escaped = (window.CSS && CSS.escape ? CSS.escape(id) : id);
  const el = root.querySelector(`[${SELECTORS.messageIdAttr}="${escaped}"]`);
  return el instanceof HTMLElement ? el : null;
}

export function getMessagePlainText(el: HTMLElement): string {
  return collectPlainText(el);
}

export function findPrecedingUserMessageContainer(
  assistantContainer: HTMLElement,
  root: ParentNode = document,
): HTMLElement | null {
  const all = findAllMessageContainers(root);
  const idx = all.indexOf(assistantContainer);
  if (idx <= 0) return null;
  for (let i = idx - 1; i >= 0; i--) {
    if (getMessageRoleFromContainer(all[i]!) === "user") return all[i]!;
  }
  return null;
}

export function isInsideAssistantMessage(node: Node | null): boolean {
  const container = findEnclosingMessage(node);
  return !!container && getMessageRoleFromContainer(container) === "assistant";
}

export function findEnclosingMessage(node: Node | null): HTMLElement | null {
  let n: Node | null = node;
  while (n && n !== document) {
    if (n instanceof HTMLElement && n.matches(SELECTORS.messageContainer)) return n;
    n = n.parentNode;
  }
  return null;
}

/**
 * Compute the within-message plain-text offsets for a given range inside an
 * assistant message container.
 */
export function computeOffsetsInMessage(
  container: HTMLElement,
  range: Range,
): AnchorSpan | null {
  const startOffset = textOffsetWithin(container, range.startContainer, range.startOffset);
  const endOffset = textOffsetWithin(container, range.endContainer, range.endOffset);
  if (startOffset == null || endOffset == null) return null;
  const text = collectPlainText(container).slice(startOffset, endOffset);
  return { offsetStart: startOffset, offsetEnd: endOffset, text };
}

/**
 * Round-trip: given offsets, recover a live Range inside a message container.
 */
export function resolveRangeFromOffsets(
  container: HTMLElement,
  offsetStart: number,
  offsetEnd: number,
): Range | null {
  const startPoint = pointAtTextOffset(container, offsetStart);
  const endPoint = pointAtTextOffset(container, offsetEnd);
  if (!startPoint || !endPoint) return null;
  const r = document.createRange();
  r.setStart(startPoint.node, startPoint.offset);
  r.setEnd(endPoint.node, endPoint.offset);
  return r;
}

/**
 * Walk from a clicked node up to the nearest block-level subregion inside the
 * enclosing assistant message. This is the highlight target while Alt is held.
 *
 * Granularity decision baked in: paragraph/list-item/code-block/table.
 * The spike report records why this granularity beats sentence-level and
 * character-range on real ChatGPT content.
 */
export function walkSubregionForHighlight(node: Node | null): SubregionHit | null {
  const message = findEnclosingMessage(node);
  if (!message || getMessageRoleFromContainer(message) !== "assistant") return null;

  let cur: HTMLElement | null = node instanceof HTMLElement ? node : node?.parentElement ?? null;
  while (cur && cur !== message) {
    if (cur.matches(SELECTORS.subregionBlocks)) break;
    cur = cur.parentElement;
  }
  const target = cur && cur !== message ? cur : message;

  const range = document.createRange();
  range.selectNodeContents(target);
  return {
    element: target,
    rect: target.getBoundingClientRect(),
    range,
    text: collectPlainText(target),
  };
}

/**
 * Build the full anchor + context payload for an Alt-click event inside an
 * assistant message. Returns null if the click is outside an assistant message
 * or the DOM does not match our assumptions.
 */
export function extractContextForClick(
  ev: MouseEvent,
): { anchor: Anchor; context: ContextPayload } | null {
  const target = ev.target as Node | null;
  const message = findEnclosingMessage(target);
  if (!message || getMessageRoleFromContainer(message) !== "assistant") return null;

  const messageId = getMessageIdFromContainer(message);
  if (!messageId) return null;

  const subregion = walkSubregionForHighlight(target);
  if (!subregion) return null;

  const span = computeOffsetsInMessage(message, subregion.range);
  if (!span) return null;

  const conversationId = getConversationIdFromUrl(window.location.href);
  const precedingUser = findPrecedingUserMessageContainer(message);
  const precedingUserId = precedingUser ? getMessageIdFromContainer(precedingUser) : null;

  return {
    anchor: { messageId, span },
    context: {
      conversationId,
      clickedSpan: span,
      parentMessage: {
        id: messageId,
        role: "assistant",
        text: collectPlainText(message),
      },
      precedingUserMessage:
        precedingUser && precedingUserId
          ? { id: precedingUserId, text: collectPlainText(precedingUser) }
          : null,
    },
  };
}

export function adapterHealthCheck(): HealthCheckResult {
  const details: HealthCheckResult["details"] = {};

  const conversationId = getConversationIdFromUrl(window.location.href);
  details.conversationIdFromUrl = conversationId != null
    ? { ok: true }
    : { ok: false, note: "URL did not match conversation pattern" };

  const scrollContainer = findScrollContainer();
  details.scrollContainer = scrollContainer
    ? { ok: true, note: `matched: ${describeElement(scrollContainer)}` }
    : { ok: false, note: "no candidate selector matched" };

  const messages = findAllMessageContainers();
  details.messageContainers = {
    ok: messages.length > 0,
    note: `found ${messages.length} with [${SELECTORS.messageIdAttr}]`,
  };

  const assistant = findAllAssistantMessageContainers();
  details.assistantContainers = {
    ok: assistant.length > 0,
    note: `found ${assistant.length} assistant messages`,
  };

  const idsOk = messages.every((m) => !!getMessageIdFromContainer(m));
  details.messageIds = idsOk
    ? { ok: true }
    : { ok: false, note: "some messages have empty data-message-id" };

  const rolesOk = messages.every((m) => !!getMessageRoleFromContainer(m));
  details.messageRoles = rolesOk
    ? { ok: true }
    : { ok: false, note: "some messages have unknown data-message-author-role" };

  return {
    ok: Object.values(details).every((d) => d.ok),
    details,
  };
}

// --- internals ---

function collectPlainText(root: Node): string {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let out = "";
  while (walker.nextNode()) out += walker.currentNode.nodeValue ?? "";
  return out;
}

/**
 * Plain-text character offset of a Range boundary point, measured from the
 * start of the container's text content. Works for both text-node and
 * element-node boundary points (e.g. `range.selectNodeContents(<p>)` sets the
 * endpoints on the <p> element itself, not a text node).
 */
function textOffsetWithin(
  container: Node,
  node: Node,
  nodeOffset: number,
): number | null {
  if (node !== container && !container.contains(node)) return null;
  const measure = document.createRange();
  try {
    measure.setStart(container, 0);
    measure.setEnd(node, nodeOffset);
  } catch {
    return null;
  }
  return measure.toString().length;
}

function pointAtTextOffset(
  container: Node,
  offset: number,
): { node: Node; offset: number } | null {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let consumed = 0;
  let last: Node | null = null;
  while (walker.nextNode()) {
    const cur = walker.currentNode;
    const len = (cur.nodeValue ?? "").length;
    if (consumed + len >= offset) {
      return { node: cur, offset: offset - consumed };
    }
    consumed += len;
    last = cur;
  }
  if (last) return { node: last, offset: (last.nodeValue ?? "").length };
  return null;
}

function describeElement(el: HTMLElement): string {
  const id = el.id ? `#${el.id}` : "";
  const cls = el.classList.length ? `.${Array.from(el.classList).slice(0, 2).join(".")}` : "";
  return `${el.tagName.toLowerCase()}${id}${cls}`;
}
