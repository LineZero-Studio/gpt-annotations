import type { AnnotationDTO } from "@chatgpt-compress/api-contract";
import { copy } from "../../../../../human/copy";
import { AnnotationList } from "./AnnotationList";
import { ForkDialog } from "./ForkDialog";
import { SharePreview } from "./SharePreview";
import { SharedSessionView } from "./SharedSessionView";
import type { ShareFlow } from "../../lib/use-share-flow";
import type { ShareLoader } from "../../lib/use-share-loader";
import type { ForkFlow } from "../../lib/use-fork-flow";

export function NotOnChatGPTView({
  loader,
  fork,
  onSelectSharedAnnotation,
  activeConversationId,
}: {
  loader: ShareLoader;
  fork: ForkFlow;
  onSelectSharedAnnotation?: (id: string) => void;
  activeConversationId: string | null;
}) {
  return (
    <main className="sidepanel sidepanel--empty">
      <header className="sidepanel__header">
        <h1>ChatGPT Compress</h1>
      </header>
      <p className="sidepanel__hint">{copy.sidePanel.emptyOnNonChatgpt}</p>
      <SharedSessionView
        loader={loader}
        activeConversationId={activeConversationId}
        onFork={fork.start}
        {...(onSelectSharedAnnotation
          ? { onSelectAnnotation: onSelectSharedAnnotation }
          : {})}
      />
      <ForkDialog fork={fork} />
    </main>
  );
}

interface ActiveSessionViewProps {
  conversationId: string | null;
  annotations: AnnotationDTO[];
  onSelect: (annotationId: string) => void;
  adapterHealthy: boolean;
  share: ShareFlow;
  loader: ShareLoader;
  fork: ForkFlow;
}

export function ActiveSessionView({
  conversationId,
  annotations,
  onSelect,
  adapterHealthy,
  share,
  loader,
  fork,
}: ActiveSessionViewProps) {
  if (!conversationId) {
    return (
      <main className="sidepanel sidepanel--active">
        <header className="sidepanel__header">
          <h1>ChatGPT Compress</h1>
        </header>
        <p className="sidepanel__hint">{copy.sidePanel.emptyOnNewChat}</p>
        <SharedSessionView
          loader={loader}
          activeConversationId={null}
          onSelectAnnotation={onSelect}
          onFork={fork.start}
        />
        <ForkDialog fork={fork} />
      </main>
    );
  }

  return (
    <main className="sidepanel sidepanel--active">
      <header className="sidepanel__header">
        <h1>ChatGPT Compress</h1>
        <span
          className="sidepanel__conversation-id"
          title={`Conversation ID: ${conversationId}`}
        >
          {conversationId.slice(0, 8)}…
        </span>
      </header>
      {!adapterHealthy ? (
        <p className="sidepanel__banner">
          {copy.sidePanel.healthCheckFailed}
        </p>
      ) : null}
      <div className="sidepanel__toolbar">
        <button
          type="button"
          className="sidepanel__primary"
          onClick={share.open}
          disabled={!share.canShare}
          title={share.shareDisabledReason ?? undefined}
        >
          Share session
        </button>
      </div>
      <AnnotationList
        annotations={annotations}
        emptyHint={copy.sidePanel.sessionEmptyHint}
        onSelect={onSelect}
      />
      <SharedSessionView
        loader={loader}
        activeConversationId={conversationId}
        onSelectAnnotation={onSelect}
        onFork={fork.start}
      />
      <SharePreview
        state={share.state}
        onCancel={share.cancel}
        onPublish={() => void share.publish()}
        onDismiss={share.dismiss}
      />
      <ForkDialog fork={fork} />
    </main>
  );
}
