import { useActiveTab } from "../../lib/use-active-tab";
import { useAnnotationSync } from "../../lib/use-annotation-sync";
import { useForkFlow } from "../../lib/use-fork-flow";
import { useShareFlow } from "../../lib/use-share-flow";
import { useShareLoader } from "../../lib/use-share-loader";
import {
  getConversationIdFromUrl,
  isOnChatGPT,
} from "../../lib/chatgpt-dom";
import { ActiveSessionView, NotOnChatGPTView } from "./views";

export function SidePanelApp() {
  const active = useActiveTab();
  const tabId = active?.tabId ?? null;
  const sync = useAnnotationSync(tabId);

  // Compute conversation ID + URL up front so the share + load hooks get
  // stable values even when we render the not-on-chatgpt fallback.
  const url = active?.url ?? null;
  const conversationId =
    sync.conversationId ??
    (url != null && isOnChatGPT(url) ? getConversationIdFromUrl(url) : null);

  const share = useShareFlow({
    annotations: sync.annotations,
    conversationId,
    conversationUrl: url,
    pageTitle:
      typeof document !== "undefined" ? document.title || null : null,
  });

  const loader = useShareLoader();
  const fork = useForkFlow();

  if (active === null) {
    return <main className="sidepanel sidepanel--loading" aria-busy="true" />;
  }

  if (active.url == null || !isOnChatGPT(active.url)) {
    return (
      <NotOnChatGPTView
        loader={loader}
        fork={fork}
        activeConversationId={conversationId}
        onSelectSharedAnnotation={sync.selectAnnotation}
      />
    );
  }

  return (
    <ActiveSessionView
      conversationId={conversationId}
      annotations={sync.annotations}
      onSelect={sync.selectAnnotation}
      adapterHealthy={sync.adapterHealthy}
      share={share}
      loader={loader}
      fork={fork}
    />
  );
}
