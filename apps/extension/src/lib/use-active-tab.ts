import { useEffect, useState } from "react";

export interface ActiveTab {
  tabId: number;
  url: string | null;
}

/**
 * Track the active tab in the focused window. Subscribes to chrome.tabs
 * events so the side panel re-renders when the user switches tabs or
 * navigates within a tab.
 *
 * Returns null until the first read completes, then an `ActiveTab` (whose
 * `url` may also be null if Chrome did not surface it).
 */
export function useActiveTab(): ActiveTab | null {
  const [active, setActive] = useState<ActiveTab | null>(null);

  useEffect(() => {
    let cancelled = false;

    const refresh = async (): Promise<void> => {
      try {
        const tabs = await chrome.tabs.query({
          active: true,
          lastFocusedWindow: true,
        });
        const tab = tabs[0];
        if (!tab || tab.id == null) {
          if (!cancelled) setActive(null);
          return;
        }
        if (!cancelled) {
          setActive({ tabId: tab.id, url: tab.url ?? null });
        }
      } catch {
        if (!cancelled) setActive(null);
      }
    };

    void refresh();

    const onActivated = (info: chrome.tabs.OnActivatedInfo): void => {
      void chrome.tabs.get(info.tabId).then((tab) => {
        if (cancelled) return;
        setActive({ tabId: info.tabId, url: tab.url ?? null });
      });
    };

    const onUpdated = (
      tabId: number,
      changeInfo: chrome.tabs.OnUpdatedInfo,
      tab: chrome.tabs.Tab,
    ): void => {
      if (!tab.active) return;
      if (changeInfo.url == null && changeInfo.status !== "complete") return;
      if (cancelled) return;
      setActive({ tabId, url: tab.url ?? null });
    };

    const onWindowFocusChanged = (windowId: number): void => {
      if (windowId === chrome.windows.WINDOW_ID_NONE) return;
      void refresh();
    };

    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.windows.onFocusChanged.addListener(onWindowFocusChanged);

    return () => {
      cancelled = true;
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.windows.onFocusChanged.removeListener(onWindowFocusChanged);
    };
  }, []);

  return active;
}
