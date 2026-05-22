import { useSyncExternalStore, type CSSProperties } from "react";
import { uiDefaults } from "../../../../../human/ui-defaults";
import { copy } from "../../../../../human/copy";
import { type AnnotationStore, type BubbleState } from "../annotation-store";
import type { ErrorClassification } from "../../messaging/cs-sw";

interface BubbleProps {
  store: AnnotationStore;
  onClose: () => void;
  onCancel: (requestId: string) => void;
  onRegenerate?: (requestId: string) => void;
  onDelete?: (requestId: string) => void;
  onRetry?: (requestId: string) => void;
}

export function Bubble({
  store,
  onClose,
  onCancel,
  onRegenerate,
  onDelete,
  onRetry,
}: BubbleProps) {
  const state = useSyncExternalStore(
    (cb) => store.subscribe(cb),
    () => store.getState(),
  );

  if (!state.bubble) return null;
  const bubble = state.bubble;

  return (
    <div
      className="compress-bubble"
      style={positionStyle(bubble)}
      role="dialog"
      aria-live={bubble.kind === "streaming" ? "polite" : undefined}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <BubbleBody
        bubble={bubble}
        onClose={onClose}
        onCancel={() => onCancel(bubble.requestId)}
        {...(onRegenerate
          ? { onRegenerate: () => onRegenerate(bubble.requestId) }
          : {})}
        {...(onDelete ? { onDelete: () => onDelete(bubble.requestId) } : {})}
        {...(onRetry ? { onRetry: () => onRetry(bubble.requestId) } : {})}
      />
    </div>
  );
}

interface BubbleBodyProps {
  bubble: BubbleState;
  onClose: () => void;
  onCancel: () => void;
  onRegenerate?: () => void;
  onDelete?: () => void;
  onRetry?: () => void;
}

function BubbleBody({
  bubble,
  onClose,
  onCancel,
  onRegenerate,
  onDelete,
  onRetry,
}: BubbleBodyProps) {
  if (bubble.kind === "streaming") {
    const placeholder = bubble.text.length === 0;
    return (
      <>
        <div className="compress-bubble__text">
          {placeholder ? (
            <span className="compress-bubble__placeholder">
              {copy.bubble.streamingPlaceholder}
            </span>
          ) : (
            <>
              {bubble.text}
              <span className="compress-bubble__cursor" aria-hidden="true">▍</span>
            </>
          )}
        </div>
        <div className="compress-bubble__actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </>
    );
  }

  if (bubble.kind === "complete") {
    return (
      <>
        <div className="compress-bubble__text">{bubble.text}</div>
        <div className="compress-bubble__actions">
          {onRegenerate ? (
            <button type="button" onClick={onRegenerate}>
              {copy.bubble.actionRegenerate}
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              onClick={onDelete}
              className="compress-bubble__danger"
            >
              {copy.bubble.actionDelete}
            </button>
          ) : null}
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </>
    );
  }

  // error
  const friendly = errorCopy(bubble.classification);
  return (
    <>
      <div className="compress-bubble__error">
        <strong>{friendly.title}</strong>
        <p>{bubble.message || friendly.body}</p>
      </div>
      <div className="compress-bubble__actions">
        {onRetry ? (
          <button type="button" onClick={onRetry}>
            {copy.bubble.actionRetry}
          </button>
        ) : null}
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </>
  );
}

function errorCopy(classification: ErrorClassification) {
  switch (classification) {
    case "missing-key":
      return copy.errors.missingApiKey;
    case "rate-limited":
      return copy.errors.rateLimited;
    case "quota":
      return copy.errors.quotaExceeded;
    case "network":
      return copy.errors.network;
    default:
      return copy.errors.other;
  }
}

function positionStyle(bubble: BubbleState): CSSProperties {
  const { x, y } = bubble.anchorPoint;
  const maxWidth = uiDefaults.bubble.maxWidth;
  const padding = uiDefaults.bubble.viewportClampPadding;
  const viewportW =
    typeof window !== "undefined" ? window.innerWidth : 1024;
  const viewportH =
    typeof window !== "undefined" ? window.innerHeight : 768;
  const left = Math.max(
    padding,
    Math.min(viewportW - maxWidth - padding, x + 16),
  );
  const top = Math.max(
    padding,
    Math.min(viewportH - uiDefaults.bubble.minHeight - padding, y + 16),
  );
  return {
    position: "fixed",
    left: `${left}px`,
    top: `${top}px`,
    maxWidth: `${maxWidth}px`,
    minWidth: `${uiDefaults.bubble.minWidth}px`,
  };
}
