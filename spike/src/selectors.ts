// All assumptions about ChatGPT's DOM live here.
// When ChatGPT ships UI changes, this is the file to patch first.

export const SELECTORS = {
  // Each message is wrapped in a container carrying role + id attributes.
  // These are the most stable signals observed historically.
  messageContainer: "[data-message-id]",
  messageRoleAttr: "data-message-author-role",
  messageIdAttr: "data-message-id",

  // Conversation turn wrappers; useful for ordering and locating siblings.
  conversationTurn: '[data-testid^="conversation-turn-"]',

  // Block-level subregion candidates inside an assistant message.
  // Used for the highlight subregion walk.
  subregionBlocks:
    "p, li, pre, table, blockquote, h1, h2, h3, h4, h5, h6, hr, figure",
} as const;

export const URL_PATTERNS = {
  conversationPath: /^\/c\/([0-9a-f-]{8,})/i,
} as const;

export const KNOWN_ROLES = ["user", "assistant", "system", "tool"] as const;
export type MessageRole = (typeof KNOWN_ROLES)[number];
