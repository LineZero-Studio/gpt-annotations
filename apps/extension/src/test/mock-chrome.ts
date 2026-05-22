import { vi } from "vitest";

interface MockTab {
  id: number;
  url?: string;
  active?: boolean;
}

type ActivatedListener = (info: { tabId: number; windowId: number }) => void;
type UpdatedListener = (
  tabId: number,
  changeInfo: { url?: string; status?: string },
  tab: MockTab,
) => void;
type WindowsFocusListener = (windowId: number) => void;

interface ChromeMockHandle {
  setActiveTab(tab: MockTab): void;
  fireUpdated(tab: MockTab, changeInfo?: { url?: string; status?: string }): void;
  fireActivated(tabId: number): void;
  restore(): void;
}

/**
 * Install a minimal `chrome` global usable from inside tests. Returns a
 * handle for driving tab change events. The harness only models the surface
 * the side-panel shell actually touches.
 */
export function installChromeMock(initialActive: MockTab | null = null): ChromeMockHandle {
  let activeTab: MockTab | null = initialActive;
  const activatedListeners = new Set<ActivatedListener>();
  const updatedListeners = new Set<UpdatedListener>();
  const focusListeners = new Set<WindowsFocusListener>();

  const chromeStub = {
    tabs: {
      query: vi.fn(async () => (activeTab ? [activeTab] : [])),
      get: vi.fn(async (tabId: number) => {
        if (activeTab && activeTab.id === tabId) return activeTab;
        throw new Error(`no such tab: ${tabId}`);
      }),
      onActivated: {
        addListener: (cb: ActivatedListener) => activatedListeners.add(cb),
        removeListener: (cb: ActivatedListener) => activatedListeners.delete(cb),
      },
      onUpdated: {
        addListener: (cb: UpdatedListener) => updatedListeners.add(cb),
        removeListener: (cb: UpdatedListener) => updatedListeners.delete(cb),
      },
    },
    windows: {
      WINDOW_ID_NONE: -1,
      onFocusChanged: {
        addListener: (cb: WindowsFocusListener) => focusListeners.add(cb),
        removeListener: (cb: WindowsFocusListener) => focusListeners.delete(cb),
      },
    },
  };

  vi.stubGlobal("chrome", chromeStub);

  return {
    setActiveTab(tab: MockTab): void {
      activeTab = tab;
    },
    fireUpdated(tab: MockTab, changeInfo = { status: "complete" }): void {
      activeTab = { ...tab, active: tab.active ?? true };
      for (const cb of updatedListeners) cb(tab.id, changeInfo, activeTab);
    },
    fireActivated(tabId: number): void {
      if (!activeTab || activeTab.id !== tabId) {
        activeTab = { id: tabId, active: true };
      }
      for (const cb of activatedListeners) cb({ tabId, windowId: 1 });
    },
    restore(): void {
      vi.unstubAllGlobals();
    },
  };
}
