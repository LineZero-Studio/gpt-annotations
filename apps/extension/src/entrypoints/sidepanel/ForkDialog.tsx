import { copy } from "../../../../../human/copy";
import type { ForkFlow } from "../../lib/use-fork-flow";

interface ForkDialogProps {
  fork: ForkFlow;
}

/**
 * Confirmation modal for fork-on-edit. Mounts in any state except idle.
 * Mirrors the share-modal styling so the two confirmation surfaces feel
 * consistent.
 */
export function ForkDialog({ fork }: ForkDialogProps) {
  const state = fork.state;
  if (state.kind === "idle") return null;

  return (
    <div
      className="share-modal__backdrop"
      onClick={() => {
        if (state.kind === "forking") return;
        if (state.kind === "forked") fork.dismiss();
        else fork.cancel();
      }}
    >
      <div
        className="share-modal"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        {state.kind === "forked" ? (
          <ForkedBody fork={fork} />
        ) : (
          <ConfirmBody fork={fork} />
        )}
      </div>
    </div>
  );
}

function ConfirmBody({ fork }: { fork: ForkFlow }) {
  const state = fork.state;
  // Narrow: not idle/forked here.
  if (
    state.kind !== "confirming" &&
    state.kind !== "forking" &&
    state.kind !== "error"
  ) {
    return null;
  }
  const snapshot = state.snapshot;
  return (
    <>
      <header className="share-modal__header">
        <h2>{copy.fork.confirmTitle}</h2>
        <p className="share-modal__intro">{copy.fork.confirmBody}</p>
        <p className="share-modal__meta">
          Parent: <code>{state.parentSlug}</code> · {snapshot.annotations.length}{" "}
          annotation{snapshot.annotations.length === 1 ? "" : "s"}
        </p>
      </header>
      {state.kind === "error" ? (
        <p className="share-modal__error" role="alert">
          {state.message}
        </p>
      ) : null}
      <footer className="share-modal__footer">
        <button
          type="button"
          onClick={fork.cancel}
          disabled={state.kind === "forking"}
        >
          {copy.fork.cancelAction}
        </button>
        <button
          type="button"
          onClick={() => void fork.confirm()}
          disabled={state.kind === "forking"}
          className="share-modal__primary"
        >
          {state.kind === "forking"
            ? "Creating fork…"
            : state.kind === "error"
              ? "Retry"
              : copy.fork.confirmAction}
        </button>
      </footer>
    </>
  );
}

function ForkedBody({ fork }: { fork: ForkFlow }) {
  if (fork.state.kind !== "forked") return null;
  const { newSlug } = fork.state;
  return (
    <>
      <header className="share-modal__header">
        <h2>Fork created</h2>
        <p className="share-modal__intro">
          A new immutable snapshot was published under the same revision root.
          You can share its link with others or load it to take ownership.
        </p>
      </header>
      <div className="share-modal__body share-modal__body--published">
        <div className="share-modal__field">
          <label>New session ID</label>
          <div className="share-modal__field-row">
            <input
              readOnly
              value={newSlug}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(newSlug).catch(() => undefined);
              }}
            >
              Copy
            </button>
          </div>
        </div>
      </div>
      <footer className="share-modal__footer">
        <button
          type="button"
          onClick={fork.dismiss}
          className="share-modal__primary"
        >
          Done
        </button>
      </footer>
    </>
  );
}
