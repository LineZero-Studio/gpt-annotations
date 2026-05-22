import { getConversationIdFromUrl } from "../lib/chatgpt-dom";

/**
 * Detect ChatGPT SPA conversation switches. ChatGPT uses
 * history.pushState/replaceState which do not fire native events, so we
 * patch them. popstate covers the back/forward case.
 *
 * Spec: when the conversation ID changes, notify listeners. The LLM
 * pipeline (epic 05) registers a listener to cancel in-flight streams
 * belonging to the previous conversation.
 */

export interface ConversationSwitchEvent {
  conversationId: string | null;
  url: string;
  previousConversationId: string | null;
}

type Listener = (event: ConversationSwitchEvent) => void;

interface SwitchDetectorHandle {
  current(): { conversationId: string | null; url: string };
  onChange(listener: Listener): () => void;
  dispose(): void;
}

const PATCHED_FLAG = Symbol.for("compress.historyPatched");

interface PatchedHistory extends History {
  [PATCHED_FLAG]?: true;
}

export function installConversationSwitchDetector(
  win: Window = window,
): SwitchDetectorHandle {
  const listeners = new Set<Listener>();
  let currentConversationId = getConversationIdFromUrl(win.location.href);
  let currentUrl = win.location.href;

  patchHistory(win.history as PatchedHistory, () => recomputeAndDispatch());
  win.addEventListener("popstate", recomputeAndDispatch);

  function recomputeAndDispatch(): void {
    const url = win.location.href;
    const id = getConversationIdFromUrl(url);
    if (url === currentUrl && id === currentConversationId) return;
    const previous = currentConversationId;
    currentConversationId = id;
    currentUrl = url;
    for (const listener of listeners) {
      listener({
        conversationId: id,
        url,
        previousConversationId: previous,
      });
    }
  }

  return {
    current() {
      return {
        conversationId: currentConversationId,
        url: currentUrl,
      };
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      win.removeEventListener("popstate", recomputeAndDispatch);
      listeners.clear();
      // We intentionally do not unpatch history; reverting the patch would
      // race with other extensions/scripts that may have layered atop it.
    },
  };
}

function patchHistory(history: PatchedHistory, onMutate: () => void): void {
  if (history[PATCHED_FLAG]) {
    // Another invocation already patched; piggy-back via a CustomEvent.
    window.addEventListener("compress:historyMutated", onMutate as EventListener);
    return;
  }
  const originalPush = history.pushState.bind(history);
  const originalReplace = history.replaceState.bind(history);
  history.pushState = function patched(...args) {
    const result = originalPush(...args);
    queueMutation();
    return result;
  };
  history.replaceState = function patched(...args) {
    const result = originalReplace(...args);
    queueMutation();
    return result;
  };
  history[PATCHED_FLAG] = true;
  window.addEventListener("compress:historyMutated", onMutate as EventListener);

  function queueMutation(): void {
    // Defer to after the navigation handler runs so location.href is updated.
    queueMicrotask(() =>
      window.dispatchEvent(new CustomEvent("compress:historyMutated")),
    );
  }
}
