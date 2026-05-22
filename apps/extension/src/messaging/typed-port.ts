/**
 * Thin wrapper around `chrome.runtime.Port` that gives postMessage and
 * onMessage typed signatures and centralizes the disconnect/cleanup
 * patterns used throughout the extension.
 */

export interface TypedPort<Outgoing, Incoming> {
  readonly name: string;
  send(message: Outgoing): void;
  onMessage(handler: (message: Incoming) => void): () => void;
  onDisconnect(handler: () => void): () => void;
  disconnect(): void;
  readonly closed: boolean;
}

export function wrapPort<Outgoing, Incoming>(
  port: chrome.runtime.Port,
): TypedPort<Outgoing, Incoming> {
  let closed = false;
  const messageHandlers = new Set<(m: Incoming) => void>();
  const disconnectHandlers = new Set<() => void>();

  port.onMessage.addListener((message) => {
    for (const handler of messageHandlers) handler(message as Incoming);
  });

  port.onDisconnect.addListener(() => {
    closed = true;
    for (const handler of disconnectHandlers) handler();
    messageHandlers.clear();
    disconnectHandlers.clear();
  });

  return {
    name: port.name,
    send(message) {
      if (closed) return;
      try {
        port.postMessage(message);
      } catch {
        closed = true;
      }
    },
    onMessage(handler) {
      messageHandlers.add(handler);
      return () => messageHandlers.delete(handler);
    },
    onDisconnect(handler) {
      if (closed) {
        handler();
        return () => undefined;
      }
      disconnectHandlers.add(handler);
      return () => disconnectHandlers.delete(handler);
    },
    disconnect() {
      if (closed) return;
      try {
        port.disconnect();
      } catch {
        // ignore
      }
      closed = true;
    },
    get closed() {
      return closed;
    },
  };
}
