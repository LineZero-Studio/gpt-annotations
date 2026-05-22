import {
  findAllAssistantMessageContainers,
  findAllMessageContainers,
  findScrollContainer,
  getConversationIdFromUrl,
  getMessageIdFromContainer,
  getMessageRoleFromContainer,
} from "./adapter";
import { SELECTORS } from "./selectors";

export interface HealthCheckResult {
  ok: boolean;
  details: Record<string, { ok: boolean; note?: string }>;
}

/**
 * Probe every assumption the adapter depends on. Surfaces a checklist
 * that the side panel renders as a non-blocking banner when something
 * breaks (story 04-03).
 */
export function runAdapterHealthCheck(
  url: string = window.location.href,
  root: ParentNode = document,
): HealthCheckResult {
  const details: HealthCheckResult["details"] = {};

  const conversationId = getConversationIdFromUrl(url);
  details.conversationIdFromUrl = conversationId != null
    ? { ok: true }
    : { ok: false, note: "URL did not match conversation pattern" };

  const scrollContainer = findScrollContainer(root);
  details.scrollContainer = scrollContainer
    ? { ok: true, note: `matched: <${scrollContainer.tagName.toLowerCase()}>` }
    : { ok: false, note: "no scrolling ancestor found above a message container" };

  const messages = findAllMessageContainers(root);
  details.messageContainers = {
    ok: messages.length > 0,
    note: `found ${messages.length} with [${SELECTORS.messageIdAttr}]`,
  };

  const assistant = findAllAssistantMessageContainers(root);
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

  return { ok: Object.values(details).every((d) => d.ok), details };
}
