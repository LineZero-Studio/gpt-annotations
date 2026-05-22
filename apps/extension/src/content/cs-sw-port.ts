import { wrapPort, type TypedPort } from "../messaging/typed-port";
import {
  CS_SW_PORT_NAME,
  type ContentToWorker,
  type WorkerToContent,
} from "../messaging/cs-sw";

/**
 * Content-script side of the CS <-> SW port. Reconnects automatically if
 * the service worker is unloaded. The port is what keeps the SW alive
 * during LLM streams; closing it shuts down the SW after the standard
 * idle window.
 *
 * Story 03-06 wires the port. The LLM client (epic 05) is the consumer.
 */

const RECONNECT_DELAY_MS = 500;

export type CsSwPort = TypedPort<ContentToWorker, WorkerToContent>;

interface CsSwClient {
  send(message: ContentToWorker): void;
  onMessage(handler: (m: WorkerToContent) => void): () => void;
  close(): void;
  readonly current: CsSwPort | null;
}

export function startCsSwClient(): CsSwClient {
  let port: CsSwPort | null = null;
  let stopped = false;
  const handlers = new Set<(m: WorkerToContent) => void>();
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = (): void => {
    if (stopped) return;
    try {
      const raw = chrome.runtime.connect({ name: CS_SW_PORT_NAME });
      const typed = wrapPort<ContentToWorker, WorkerToContent>(raw);
      port = typed;
      typed.onMessage((m) => {
        for (const handler of handlers) handler(m);
      });
      typed.onDisconnect(() => {
        if (port === typed) port = null;
        if (stopped) return;
        reconnectTimer = setTimeout(connect, RECONNECT_DELAY_MS);
      });
    } catch {
      if (stopped) return;
      reconnectTimer = setTimeout(connect, RECONNECT_DELAY_MS);
    }
  };

  connect();

  return {
    send(message) {
      port?.send(message);
    },
    onMessage(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    close() {
      stopped = true;
      if (reconnectTimer != null) clearTimeout(reconnectTimer);
      reconnectTimer = null;
      port?.disconnect();
      port = null;
      handlers.clear();
    },
    get current() {
      return port;
    },
  };
}
