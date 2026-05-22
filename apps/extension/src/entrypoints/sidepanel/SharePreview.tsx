import { useEffect, useRef } from "react";
import type { SessionSnapshotDTO } from "@chatgpt-compress/api-contract";
import { copy } from "../../../../../human/copy";
import type { ShareState } from "../../lib/use-share-flow";

interface SharePreviewProps {
  state: ShareState;
  onCancel: () => void;
  onPublish: () => void;
  onDismiss: () => void;
}

/**
 * Modal-style overlay rendered inside the side panel for the share flow.
 * Renders four states: preview / publishing / published / error. Idle is
 * not rendered.
 *
 * The "preview" state shows every annotation's captured assistant + user
 * snapshots so the user explicitly sees what's about to leave their
 * account before confirming.
 */
export function SharePreview({
  state,
  onCancel,
  onPublish,
  onDismiss,
}: SharePreviewProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.kind === "idle") return;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (state.kind === "publishing") return;
      if (state.kind === "published") onDismiss();
      else onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [state.kind, onCancel, onDismiss]);

  if (state.kind === "idle") return null;

  return (
    <div
      className="share-modal__backdrop"
      onClick={() => {
        if (state.kind === "publishing") return;
        if (state.kind === "published") onDismiss();
        else onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className="share-modal"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        {state.kind === "preview" || state.kind === "publishing" || state.kind === "error" ? (
          <PreviewBody
            state={state}
            onCancel={onCancel}
            onPublish={onPublish}
          />
        ) : (
          <PublishedBody state={state} onDismiss={onDismiss} />
        )}
      </div>
    </div>
  );
}

interface PreviewBodyProps {
  state: Extract<ShareState, { kind: "preview" | "publishing" | "error" }>;
  onCancel: () => void;
  onPublish: () => void;
}

function PreviewBody({ state, onCancel, onPublish }: PreviewBodyProps) {
  const snapshot = state.snapshot;
  const totalChars = sumPreviewChars(snapshot);

  return (
    <>
      <header className="share-modal__header">
        <h2>{copy.share.previewTitle}</h2>
        <p className="share-modal__intro">{copy.share.previewIntro}</p>
        <p className="share-modal__meta">
          {snapshot.annotations.length} annotation
          {snapshot.annotations.length === 1 ? "" : "s"} ·{" "}
          {totalChars.toLocaleString()} chars of captured text
        </p>
      </header>
      <div className="share-modal__body">
        {snapshot.annotations.map((a, i) => (
          <article
            key={`${a.messageId}-${a.span.offsetStart}-${i}`}
            className="share-modal__annotation"
          >
            <h3 className="share-modal__annotation-title">
              <span className="share-modal__num">{i + 1}</span>
              <span className="share-modal__compression">
                {a.compressionText}
              </span>
            </h3>
            <details>
              <summary>
                Captured context · {a.capturedParentMessageText.length} chars
                assistant
                {a.capturedPrecedingUserMessageText
                  ? ` · ${a.capturedPrecedingUserMessageText.length} chars user`
                  : ""}
              </summary>
              {a.capturedPrecedingUserMessageText ? (
                <section className="share-modal__captured">
                  <h4>User prompt</h4>
                  <pre>{a.capturedPrecedingUserMessageText}</pre>
                </section>
              ) : null}
              <section className="share-modal__captured">
                <h4>Assistant message</h4>
                <pre>{a.capturedParentMessageText}</pre>
              </section>
            </details>
          </article>
        ))}
      </div>
      {state.kind === "error" ? (
        <p className="share-modal__error" role="alert">
          {state.message}
        </p>
      ) : null}
      <footer className="share-modal__footer">
        <button
          type="button"
          onClick={onCancel}
          disabled={state.kind === "publishing"}
        >
          {copy.share.previewCancel}
        </button>
        <button
          type="button"
          onClick={onPublish}
          disabled={state.kind === "publishing"}
          className="share-modal__primary"
        >
          {state.kind === "publishing"
            ? "Publishing…"
            : state.kind === "error"
              ? "Retry"
              : copy.share.previewConfirm}
        </button>
      </footer>
    </>
  );
}

interface PublishedBodyProps {
  state: Extract<ShareState, { kind: "published" }>;
  onDismiss: () => void;
}

function PublishedBody({ state, onDismiss }: PublishedBodyProps) {
  return (
    <>
      <header className="share-modal__header">
        <h2>{copy.share.publishSuccessTitle}</h2>
      </header>
      <div className="share-modal__body share-modal__body--published">
        <CopyableField label="Extension URL" value={state.extensionUrl} />
        <CopyableField label={copy.share.fallbackSessionIdLabel} value={state.slug} />
        <CopyableField
          label={copy.share.fallbackConversationUrlLabel}
          value={state.conversationUrl}
        />
      </div>
      <footer className="share-modal__footer">
        <button
          type="button"
          onClick={onDismiss}
          className="share-modal__primary"
        >
          Done
        </button>
      </footer>
    </>
  );
}

interface CopyableFieldProps {
  label: string;
  value: string;
}

function CopyableField({ label, value }: CopyableFieldProps) {
  return (
    <div className="share-modal__field">
      <label>{label}</label>
      <div className="share-modal__field-row">
        <input readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(value).catch(() => undefined);
          }}
        >
          Copy
        </button>
      </div>
    </div>
  );
}

function sumPreviewChars(snapshot: SessionSnapshotDTO): number {
  let total = 0;
  for (const a of snapshot.annotations) {
    total += a.capturedParentMessageText.length;
    total += a.capturedPrecedingUserMessageText?.length ?? 0;
    total += a.compressionText.length;
  }
  return total;
}
