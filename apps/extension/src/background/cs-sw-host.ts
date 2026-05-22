import { wrapPort, type TypedPort } from "../messaging/typed-port";
import {
  CS_SW_PORT_NAME,
  type ContentToWorker,
  type WorkerToContent,
} from "../messaging/cs-sw";

/**
 * Service-worker side of the CS <-> SW port. Tracks one port per tab so
 * the LLM client (epic 05) can route stream events back to the right
 * content script. Re-binds on reconnect.
 *
 * Story 03-06 wires the listener; the LLM stream pipeline lands in epic 05.
 */

type CsSwHostPort = TypedPort<WorkerToContent, ContentToWorker>;

const portsByTab = new Map<number, CsSwHostPort>();
const messageHandlers = new Set<
  (m: ContentToWorker, ctx: { tabId: number }) => void
>();

export function startCsSwHost(): () => void {
  const onConnect = (port: chrome.runtime.Port): void => {
    if (port.name !== CS_SW_PORT_NAME) return;
    const tabId = port.sender?.tab?.id;
    if (tabId == null) {
      port.disconnect();
      return;
    }
    portsByTab.get(tabId)?.disconnect();
    const typed = wrapPort<WorkerToContent, ContentToWorker>(port);
    portsByTab.set(tabId, typed);
    typed.onMessage((m) => {
      for (const handler of messageHandlers) handler(m, { tabId });
    });
    typed.onDisconnect(() => {
      if (portsByTab.get(tabId) === typed) portsByTab.delete(tabId);
    });
  };

  chrome.runtime.onConnect.addListener(onConnect);
  return () => {
    chrome.runtime.onConnect.removeListener(onConnect);
    for (const port of portsByTab.values()) port.disconnect();
    portsByTab.clear();
    messageHandlers.clear();
  };
}

export function sendToContent(
  tabId: number,
  message: WorkerToContent,
): boolean {
  const port = portsByTab.get(tabId);
  if (!port) return false;
  port.send(message);
  return true;
}

export function onContentMessage(
  handler: (m: ContentToWorker, ctx: { tabId: number }) => void,
): () => void {
  messageHandlers.add(handler);
  return () => messageHandlers.delete(handler);
}

export function activeContentTabIds(): number[] {
  return Array.from(portsByTab.keys());
}
