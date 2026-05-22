import { describe, expect, it, vi } from "vitest";
import { wrapPort } from "./typed-port";

interface MockPort {
  name: string;
  postMessage: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  onMessage: {
    addListener: (cb: (m: unknown) => void) => void;
    removeListener: (cb: (m: unknown) => void) => void;
  };
  onDisconnect: {
    addListener: (cb: () => void) => void;
    removeListener: (cb: () => void) => void;
  };
  fire(m: unknown): void;
  fireDisconnect(): void;
}

function makeMockPort(name = "test"): MockPort {
  const onMessageListeners = new Set<(m: unknown) => void>();
  const onDisconnectListeners = new Set<() => void>();
  return {
    name,
    postMessage: vi.fn(),
    disconnect: vi.fn(),
    onMessage: {
      addListener: (cb) => onMessageListeners.add(cb),
      removeListener: (cb) => onMessageListeners.delete(cb),
    },
    onDisconnect: {
      addListener: (cb) => onDisconnectListeners.add(cb),
      removeListener: (cb) => onDisconnectListeners.delete(cb),
    },
    fire(m) {
      for (const cb of onMessageListeners) cb(m);
    },
    fireDisconnect() {
      for (const cb of onDisconnectListeners) cb();
    },
  };
}

interface Out {
  type: "ping";
}
interface In {
  type: "pong";
}

describe("wrapPort", () => {
  it("forwards postMessage to the underlying port", () => {
    const raw = makeMockPort();
    const typed = wrapPort<Out, In>(raw as unknown as chrome.runtime.Port);
    typed.send({ type: "ping" });
    expect(raw.postMessage).toHaveBeenCalledWith({ type: "ping" });
  });

  it("dispatches incoming messages to handlers", () => {
    const raw = makeMockPort();
    const typed = wrapPort<Out, In>(raw as unknown as chrome.runtime.Port);
    const handler = vi.fn();
    typed.onMessage(handler);
    raw.fire({ type: "pong" });
    expect(handler).toHaveBeenCalledWith({ type: "pong" });
  });

  it("marks closed and fires disconnect handlers on port disconnect", () => {
    const raw = makeMockPort();
    const typed = wrapPort<Out, In>(raw as unknown as chrome.runtime.Port);
    const onDisc = vi.fn();
    typed.onDisconnect(onDisc);
    raw.fireDisconnect();
    expect(onDisc).toHaveBeenCalledTimes(1);
    expect(typed.closed).toBe(true);
  });

  it("send is a no-op after disconnect", () => {
    const raw = makeMockPort();
    const typed = wrapPort<Out, In>(raw as unknown as chrome.runtime.Port);
    raw.fireDisconnect();
    typed.send({ type: "ping" });
    expect(raw.postMessage).not.toHaveBeenCalled();
  });

  it("registering an onDisconnect handler after close fires it immediately", () => {
    const raw = makeMockPort();
    const typed = wrapPort<Out, In>(raw as unknown as chrome.runtime.Port);
    raw.fireDisconnect();
    const onDisc = vi.fn();
    typed.onDisconnect(onDisc);
    expect(onDisc).toHaveBeenCalledTimes(1);
  });

  it("disconnect() forwards to the underlying port and marks closed", () => {
    const raw = makeMockPort();
    const typed = wrapPort<Out, In>(raw as unknown as chrome.runtime.Port);
    typed.disconnect();
    expect(raw.disconnect).toHaveBeenCalled();
    expect(typed.closed).toBe(true);
  });
});
