import { useEffect, useRef, useState } from "react";
import { wrapPort, type TypedPort } from "./typed-port";
import {
  SP_CS_PORT_NAME,
  type ContentToSidePanel,
  type SidePanelToContent,
} from "./sp-cs";

type SpCsPort = TypedPort<SidePanelToContent, ContentToSidePanel>;

interface UseSpCsPortResult {
  port: SpCsPort | null;
  lastMessage: ContentToSidePanel | null;
}

const RECONNECT_DELAY_MS = 500;

/**
 * Opens a long-lived port to the content script on the given tab. If the
 * content script reloads (e.g., the user navigates within ChatGPT), the
 * port disconnects and is re-established after a short delay.
 */
export function useSpCsPort(tabId: number | null): UseSpCsPortResult {
  const [port, setPort] = useState<SpCsPort | null>(null);
  const [lastMessage, setLastMessage] = useState<ContentToSidePanel | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (tabId == null) {
      setPort(null);
      return;
    }
    let cancelled = false;

    const connect = (): void => {
      if (cancelled) return;
      try {
        const raw = chrome.tabs.connect(tabId, { name: SP_CS_PORT_NAME });
        const typed = wrapPort<SidePanelToContent, ContentToSidePanel>(raw);
        typed.onMessage((m) => {
          if (cancelled) return;
          setLastMessage(m);
        });
        typed.onDisconnect(() => {
          if (cancelled) return;
          setPort(null);
          reconnectTimer.current = setTimeout(connect, RECONNECT_DELAY_MS);
        });
        setPort(typed);
      } catch {
        if (cancelled) return;
        reconnectTimer.current = setTimeout(connect, RECONNECT_DELAY_MS);
      }
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer.current != null) clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
      setPort((current) => {
        current?.disconnect();
        return null;
      });
    };
  }, [tabId]);

  return { port, lastMessage };
}
