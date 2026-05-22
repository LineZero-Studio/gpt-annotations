// All assumptions about ChatGPT's DOM live here. This is the patch surface
// when ChatGPT ships UI changes.
//
// Spike findings (docs/chatgpt-dom-extractor-spike.md):
// - [data-message-id] + data-message-author-role survived live runs.
// - The scroll container is found behavior-first, not by class names.
// - data-start / data-end on subregion elements expose the markdown source
//   offsets and are the preferred anchor space (hybrid strategy).

export const SELECTORS = {
  messageContainer: "[data-message-id]",
  messageRoleAttr: "data-message-author-role",
  messageIdAttr: "data-message-id",
  conversationTurn: '[data-testid^="conversation-turn-"]',
  subregionBlocks:
    "p, li, pre, table, blockquote, h1, h2, h3, h4, h5, h6, hr, figure",
} as const;

export const ATTRS = {
  markdownStart: "data-start",
  markdownEnd: "data-end",
} as const;

export const URL_PATTERNS = {
  conversationPath: /^\/c\/([0-9a-f-]{8,})/i,
} as const;

export const KNOWN_ROLES = ["user", "assistant", "system", "tool"] as const;
export type MessageRole = (typeof KNOWN_ROLES)[number];
