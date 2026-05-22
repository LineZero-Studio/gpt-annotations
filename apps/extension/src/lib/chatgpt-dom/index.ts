export {
  anchorsOverlap,
  extractContextForClick,
  findAllAssistantMessageContainers,
  findAllMessageContainers,
  findEnclosingMessage,
  findMessageContainerByMessageId,
  findPrecedingUserMessageContainer,
  findScrollContainer,
  getConversationIdFromUrl,
  getMessageIdFromContainer,
  getMessagePlainText,
  getMessageRoleFromContainer,
  isInsideAssistantMessage,
  isOnChatGPT,
  resolveRangeFromAnchor,
  walkSubregionForHighlight,
} from "./adapter";

export { runAdapterHealthCheck } from "./health";
export type { HealthCheckResult } from "./health";

export { SELECTORS, KNOWN_ROLES } from "./selectors";
export type { MessageRole } from "./selectors";

export type {
  Anchor,
  AnchorSource,
  AnchorSpan,
  ClickContext,
  SubregionHit,
} from "./types";
