import { useState, useMemo } from "react";
import type {
  AnnotationDTO,
  LoadResponseDTO,
} from "@chatgpt-compress/api-contract";
import { copy } from "../../../../../human/copy";
import type { ShareLoader } from "../../lib/use-share-loader";
import type { ForkFlow } from "../../lib/use-fork-flow";

interface SharedSessionViewProps {
  loader: ShareLoader;
  /** Conversation ID of the active ChatGPT tab (null if not on chatgpt.com). */
  activeConversationId: string | null;
  /** Forwarded so the user can jump to the captured conversation. */
  onSelectAnnotation?: (annotationId: string) => void;
  /** Fork-on-edit flow; opens the confirmation dialog. */
  onFork: ForkFlow["start"];
}

/**
 * Side-panel view for an opened shared session. Renders three states:
 *
 *   - input form (no session loaded yet) for pasting a slug or share URL
 *   - read-only snapshot view when a session is loaded
 *   - error card with retry for transient failures
 *
 * Story 07-04 (conversation-mismatch read-only view) lives here too:
 * if the loaded snapshot's chatgptConversationId doesn't match the
 * recipient's current tab, captured snapshots render inline alongside
 * each annotation; otherwise the recipient sees a slim list and can
 * click any item to scroll the live page.
 */
export function SharedSessionView({
  loader,
  activeConversationId,
  onSelectAnnotation,
  onFork,
}: SharedSessionViewProps) {
  const [draft, setDraft] = useState("");
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void loader.load(draft);
  };

  if (loader.state.kind === "loaded") {
    return (
      <LoadedView
        record={loader.state.record}
        activeConversationId={activeConversationId}
        onClose={loader.close}
        onLoadSlug={loader.loadSlug}
        onFork={onFork}
        {...(onSelectAnnotation ? { onSelectAnnotation } : {})}
      />
    );
  }

  return (
    <section className="shared-session">
      <header className="shared-session__header">
        <h2>Load a shared session</h2>
        <p className="shared-session__hint">
          Paste a share URL or a <code>cmp_</code> session ID someone sent you.
        </p>
      </header>
      <form className="shared-session__form" onSubmit={onSubmit}>
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="cmp_… or chrome-extension://…#share=cmp_…"
          spellCheck={false}
          autoComplete="off"
        />
        <button
          type="submit"
          disabled={loader.state.kind === "loading" || draft.trim().length === 0}
        >
          {loader.state.kind === "loading" ? "Loading…" : "Load"}
        </button>
      </form>
      {loader.state.kind === "error" ? (
        <div className="shared-session__error" role="alert">
          <p>{loader.state.message}</p>
          {loader.state.retryable && loader.state.slug ? (
            <button
              type="button"
              onClick={() => void loader.reload()}
            >
              Retry
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

interface LoadedViewProps {
  record: LoadResponseDTO;
  activeConversationId: string | null;
  onClose: () => void;
  onLoadSlug: (slug: string) => Promise<void>;
  onFork: ForkFlow["start"];
  onSelectAnnotation?: (annotationId: string) => void;
}

function LoadedView({
  record,
  activeConversationId,
  onClose,
  onLoadSlug,
  onFork,
  onSelectAnnotation,
}: LoadedViewProps) {
  const { snapshot, publicSlug, canonSessionId } = record;
  const conversationsMatch = useMemo(
    () =>
      activeConversationId != null &&
      activeConversationId === snapshot.metadata.chatgptConversationId,
    [activeConversationId, snapshot.metadata.chatgptConversationId],
  );

  return (
    <section className="shared-session shared-session--loaded">
      <header className="shared-session__header">
        <div className="shared-session__title-row">
          <h2>Shared session</h2>
          <div className="shared-session__title-actions">
            <button
              type="button"
              className="shared-session__fork"
              onClick={() => onFork(publicSlug, snapshot)}
              title="Create an editable copy under the same revision root"
            >
              Fork to my drafts
            </button>
            <button
              type="button"
              className="shared-session__close"
              onClick={onClose}
              aria-label="Close shared session"
            >
              ✕
            </button>
          </div>
        </div>
        <p className="shared-session__slug">
          <code>{publicSlug}</code>
        </p>
        {canonSessionId ? (
          <NewerVersionBanner
            canonSessionId={canonSessionId}
            onLoadLatest={() => void onLoadSlug(canonSessionId)}
          />
        ) : null}
        {!conversationsMatch ? (
          <div className="shared-session__mismatch">
            <p>
              This snapshot was captured on a different ChatGPT conversation
              than the one you have open. The annotations below render against
              the captured text inline; live pins aren't shown.
            </p>
            <a
              href={snapshot.metadata.chatgptConversationUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open the original conversation ↗
            </a>
          </div>
        ) : (
          <p className="shared-session__match">
            You're on the matching conversation. Click an annotation to scroll
            the page to it.
          </p>
        )}
      </header>
      <ol className="shared-annotations">
        {snapshot.annotations.map((annotation, i) => (
          <SharedAnnotationCard
            key={`${annotation.messageId}-${annotation.span.offsetStart}-${i}`}
            annotation={annotation}
            number={i + 1}
            showCapturedContext={!conversationsMatch}
            {...(conversationsMatch && onSelectAnnotation
              ? { onSelect: () => onSelectAnnotation(annotationKey(annotation)) }
              : {})}
          />
        ))}
      </ol>
    </section>
  );
}

interface SharedAnnotationCardProps {
  annotation: AnnotationDTO;
  number: number;
  showCapturedContext: boolean;
  onSelect?: () => void;
}

function SharedAnnotationCard({
  annotation,
  number,
  showCapturedContext,
  onSelect,
}: SharedAnnotationCardProps) {
  return (
    <li className="shared-annotation">
      <div className="shared-annotation__head">
        <span className="shared-annotation__num">{number}</span>
        {onSelect ? (
          <button
            type="button"
            className="shared-annotation__compression shared-annotation__compression--link"
            onClick={onSelect}
            title="Scroll the conversation to this annotation"
          >
            {annotation.compressionText}
          </button>
        ) : (
          <p className="shared-annotation__compression">
            {annotation.compressionText}
          </p>
        )}
      </div>
      {showCapturedContext ? (
        <>
          {annotation.capturedPrecedingUserMessageText ? (
            <details className="shared-annotation__captured" open>
              <summary>User prompt</summary>
              <pre>{annotation.capturedPrecedingUserMessageText}</pre>
            </details>
          ) : null}
          <details className="shared-annotation__captured" open>
            <summary>
              Assistant message ({annotation.capturedParentMessageText.length}{" "}
              chars)
            </summary>
            <pre>{annotation.capturedParentMessageText}</pre>
          </details>
        </>
      ) : null}
    </li>
  );
}

function annotationKey(a: AnnotationDTO): string {
  return `${a.messageId}#${a.span.source}:${a.span.offsetStart}-${a.span.offsetEnd}`;
}

interface NewerVersionBannerProps {
  canonSessionId: string;
  onLoadLatest: () => void;
}

/**
 * Non-blocking banner per story 07-06. Dismissable in-session (the
 * dismissal is local to this React tree — re-shows on the next load).
 */
function NewerVersionBanner({
  canonSessionId,
  onLoadLatest,
}: NewerVersionBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <div className="shared-session__newer">
      <span>
        {copy.sidePanel.versionedSessionBanner}{" "}
        <code>{canonSessionId.slice(0, 12)}…</code>
      </span>
      <div className="shared-session__newer-actions">
        <button type="button" onClick={onLoadLatest}>
          {copy.sidePanel.loadLatestVersion}
        </button>
        <button
          type="button"
          className="shared-session__newer-dismiss"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
