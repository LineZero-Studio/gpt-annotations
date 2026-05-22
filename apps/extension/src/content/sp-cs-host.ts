import { wrapPort } from "../messaging/typed-port";
import {
  SP_CS_PORT_NAME,
  type ContentToSidePanel,
  type SidePanelToContent,
} from "../messaging/sp-cs";

/**
 * Content-script side of the SP <-> CS port. Tracks at most one active
 * side-panel port per tab. Re-binds on reconnect.
 *
 * Story 03-05 wires the listener; sender/handler integration with session
 * state lands in story 06-06 and the conversation-switch story 04-04.
 */

let activePort:
  | ReturnType<typeof wrapPort<ContentToSidePanel, SidePanelToContent>>
  | null = null;
const messageHandlers = new Set<(m: SidePanelToContent) => void>();

export function startSpCsHost(): () => void {
  const onConnect = (port: chrome.runtime.Port): void => {
    if (port.name !== SP_CS_PORT_NAME) return;
    activePort?.disconnect();
    const typed = wrapPort<ContentToSidePanel, SidePanelToContent>(port);
    activePort = typed;
    typed.onMessage((m) => {
      for (const handler of messageHandlers) handler(m);
    });
    typed.onDisconnect(() => {
      if (activePort === typed) activePort = null;
    });
  };

  chrome.runtime.onConnect.addListener(onConnect);
  return () => {
    chrome.runtime.onConnect.removeListener(onConnect);
    activePort?.disconnect();
    activePort = null;
    messageHandlers.clear();
  };
}

export function emitToSidePanel(message: ContentToSidePanel): boolean {
  if (!activePort) return false;
  activePort.send(message);
  return true;
}

export function onSidePanelMessage(
  handler: (m: SidePanelToContent) => void,
): () => void {
  messageHandlers.add(handler);
  return () => messageHandlers.delete(handler);
}
