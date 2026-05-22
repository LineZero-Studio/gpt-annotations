import { ATTRS, KNOWN_ROLES, SELECTORS, URL_PATTERNS, type MessageRole } from "./selectors";
import { uiDefaults } from "../../../../../human/ui-defaults";
import type { Anchor, AnchorSpan, ClickContext, SubregionHit } from "./types";

// ---------- Anchor equality ----------

/**
 * Two anchors are considered the same when they point at the same message
 * and overlap by more than the configured ratio. The threshold lives in
 * human/ui-defaults so reviewers can tune the "near-duplicate click"
 * tolerance without touching code.
 */
export function anchorsOverlap(a: Anchor, b: Anchor): boolean {
  if (a.messageId !== b.messageId) return false;
  if (a.span.source !== b.span.source) return false;
  const overlap = Math.max(
    0,
    Math.min(a.span.offsetEnd, b.span.offsetEnd) -
      Math.max(a.span.offsetStart, b.span.offsetStart),
  );
  if (overlap === 0) return false;
  const minLen = Math.min(
    a.span.offsetEnd - a.span.offsetStart,
    b.span.offsetEnd - b.span.offsetStart,
  );
  if (minLen <= 0) return false;
  return overlap / minLen >= uiDefaults.annotations.sameSpanOverlapThreshold;
}

// ---------- URL ----------

export function getConversationIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname !== "chatgpt.com") return null;
    const match = URL_PATTERNS.conversationPath.exec(u.pathname);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

export function isOnChatGPT(url: string): boolean {
  try {
    return new URL(url).hostname === "chatgpt.com";
  } catch {
    return false;
  }
}

// ---------- Message lookups ----------

export function findAllMessageContainers(root: ParentNode = document): HTMLElement[] {
  return Array.from(root.querySelectorAll(SELECTORS.messageContainer)).filter(
    (el): el is HTMLElement => el instanceof HTMLElement,
  );
}

export function findAllAssistantMessageContainers(
  root: ParentNode = document,
): HTMLElement[] {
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
  const escaped =
    typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape(id)
      : id;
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

// ---------- Scroll container ----------

/**
 * Behavior-based detection: from the first message container, walk up to
 * the nearest ancestor that actually scrolls. Avoids class-name guessing.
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

// ---------- Subregion highlight ----------

/**
 * Walk from a clicked node up to the nearest block-level subregion inside
 * the enclosing assistant message. Granularity decision settled in the
 * spike: block-level via SELECTORS.subregionBlocks.
 */
export function walkSubregionForHighlight(node: Node | null): SubregionHit | null {
  const message = findEnclosingMessage(node);
  if (!message || getMessageRoleFromContainer(message) !== "assistant") return null;

  let cur: HTMLElement | null =
    node instanceof HTMLElement ? node : node?.parentElement ?? null;
  while (cur && cur !== message) {
    if (cur.matches(SELECTORS.subregionBlocks)) break;
    cur = cur.parentElement;
  }
  const target = cur && cur !== message ? cur : message;

  const range = target.ownerDocument!.createRange();
  range.selectNodeContents(target);
  return {
    element: target,
    rect: target.getBoundingClientRect(),
    range,
    text: collectPlainText(target),
  };
}

// ---------- Anchor capture ----------

/**
 * Extract a hybrid anchor + full click context for an Alt-click inside an
 * assistant message. Returns null if the click is outside an assistant
 * message or the DOM does not match our assumptions.
 *
 * Anchor strategy (spike decision):
 *   - If the subregion element exposes ChatGPT's data-start / data-end
 *     attributes, prefer those (source: "markdown"). They are stable across
 *     re-renders and free to read.
 *   - Otherwise compute plain-text offsets via Range against the message's
 *     plain-text rendering (source: "plain").
 */
export function extractContextForClick(ev: MouseEvent): ClickContext | null {
  const target = ev.target as Node | null;
  const message = findEnclosingMessage(target);
  if (!message || getMessageRoleFromContainer(message) !== "assistant") return null;

  const messageId = getMessageIdFromContainer(message);
  if (!messageId) return null;

  const subregion = walkSubregionForHighlight(target);
  if (!subregion) return null;

  const span = computeAnchorSpan(message, subregion.element, subregion.range);
  if (!span) return null;

  const conversationId = getConversationIdFromUrl(window.location.href);
  const precedingUser = findPrecedingUserMessageContainer(message);
  const precedingUserId = precedingUser ? getMessageIdFromContainer(precedingUser) : null;

  return {
    conversationId,
    anchor: { messageId, span },
    parentMessage: {
      id: messageId,
      text: collectPlainText(message),
    },
    precedingUserMessage:
      precedingUser && precedingUserId
        ? { id: precedingUserId, text: collectPlainText(precedingUser) }
        : null,
  };
}

function computeAnchorSpan(
  container: HTMLElement,
  subregion: HTMLElement,
  range: Range,
): AnchorSpan | null {
  const markdown = readMarkdownOffsets(subregion);
  const text = collectPlainText(subregion);
  if (markdown) {
    return {
      offsetStart: markdown.start,
      offsetEnd: markdown.end,
      text,
      source: "markdown",
    };
  }

  const startOffset = textOffsetWithin(container, range.startContainer, range.startOffset);
  const endOffset = textOffsetWithin(container, range.endContainer, range.endOffset);
  if (startOffset == null || endOffset == null) return null;
  return {
    offsetStart: startOffset,
    offsetEnd: endOffset,
    text,
    source: "plain",
  };
}

function readMarkdownOffsets(
  el: HTMLElement,
): { start: number; end: number } | null {
  const startAttr = el.getAttribute(ATTRS.markdownStart);
  const endAttr = el.getAttribute(ATTRS.markdownEnd);
  if (startAttr == null || endAttr == null) return null;
  const start = Number.parseInt(startAttr, 10);
  const end = Number.parseInt(endAttr, 10);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return { start, end };
}

// ---------- Anchor resolution ----------

/**
 * Given a stored anchor span, resolve it back to a live Range inside the
 * message container. Markdown anchors look up `[data-start][data-end]`
 * descendants. Plain-text anchors walk text nodes via a measuring Range.
 *
 * Both paths fall back to text-based search (via the captured `text`
 * field) when the primary lookup misses; this covers cases where ChatGPT
 * re-rendered the message and shifted attributes.
 */
export function resolveRangeFromAnchor(
  container: HTMLElement,
  span: AnchorSpan,
): Range | null {
  if (span.source === "markdown") {
    const direct = findDescendantWithMarkdownRange(container, span);
    if (direct) {
      const range = container.ownerDocument!.createRange();
      range.selectNodeContents(direct);
      return range;
    }
  }
  if (span.source === "plain") {
    const range = resolveRangeFromPlainOffsets(
      container,
      span.offsetStart,
      span.offsetEnd,
    );
    if (range) return range;
  }
  return resolveRangeByTextFallback(container, span.text);
}

function findDescendantWithMarkdownRange(
  container: HTMLElement,
  span: AnchorSpan,
): HTMLElement | null {
  const candidates = container.querySelectorAll<HTMLElement>(
    `[${ATTRS.markdownStart}][${ATTRS.markdownEnd}]`,
  );
  for (const el of Array.from(candidates)) {
    const range = readMarkdownOffsets(el);
    if (!range) continue;
    if (range.start === span.offsetStart && range.end === span.offsetEnd) {
      return el;
    }
  }
  return null;
}

function resolveRangeFromPlainOffsets(
  container: HTMLElement,
  offsetStart: number,
  offsetEnd: number,
): Range | null {
  const start = pointAtTextOffset(container, offsetStart);
  const end = pointAtTextOffset(container, offsetEnd);
  if (!start || !end) return null;
  const range = container.ownerDocument!.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range;
}

function resolveRangeByTextFallback(
  container: HTMLElement,
  text: string,
): Range | null {
  if (text.length === 0) return null;
  const fullText = collectPlainText(container);
  const idx = fullText.indexOf(text);
  if (idx < 0) return null;
  return resolveRangeFromPlainOffsets(container, idx, idx + text.length);
}

// ---------- internals ----------

function collectPlainText(root: Node): string {
  const walker = (root.ownerDocument ?? document).createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT,
  );
  let out = "";
  while (walker.nextNode()) out += walker.currentNode.nodeValue ?? "";
  return out;
}

function textOffsetWithin(
  container: Node,
  node: Node,
  nodeOffset: number,
): number | null {
  if (node !== container && !container.contains(node)) return null;
  const measure = (container.ownerDocument ?? document).createRange();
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
  const walker = (container.ownerDocument ?? document).createTreeWalker(
    container,
    NodeFilter.SHOW_TEXT,
  );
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
