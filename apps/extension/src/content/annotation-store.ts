import type {
  AnnotationDTO,
  AnchorSpan,
} from "@chatgpt-compress/api-contract";
import type {
  ErrorClassification,
  GenerationMetadata,
} from "../messaging/cs-sw";
import { anchorsOverlap, type Anchor } from "../lib/chatgpt-dom";

/**
 * Reactive store for the content-script's view of compression state:
 * which bubble is open, what's in-flight, what completed annotations
 * live in the current conversation.
 *
 * Story 06-04 uses the bubble field; 06-05 (pins) and 06-06 (sidebar)
 * consume the annotations map. The store is the SP↔CS sync surface for
 * annotation state (story 03-05 / 06-06 forwards changes through the
 * port).
 */

export interface AnchorPoint {
  x: number;
  y: number;
}

interface BubbleBase {
  requestId: string;
  conversationId: string;
  anchor: Anchor;
  anchorPoint: AnchorPoint;
  // Captured snapshots set when the bubble opens. Used to construct the
  // AnnotationDTO when the stream completes so the persistent annotation
  // is self-contained and shareable.
  capturedParentMessageText: string;
  capturedPrecedingUserMessageText: string | null;
}

export type BubbleState =
  | (BubbleBase & { kind: "streaming"; text: string })
  | (BubbleBase & {
      kind: "complete";
      text: string;
      metadata: GenerationMetadata;
    })
  | (BubbleBase & {
      kind: "error";
      classification: ErrorClassification;
      message: string;
      retryAfterMs?: number;
    });

export interface AnnotationsByAnchor {
  [anchorKey: string]: AnnotationDTO;
}

export interface AnnotationStoreState {
  conversationId: string | null;
  bubble: BubbleState | null;
  annotations: AnnotationsByAnchor;
}

const INITIAL_STATE: AnnotationStoreState = {
  conversationId: null,
  bubble: null,
  annotations: {},
};

export type Listener = () => void;

export function anchorKey(anchor: { messageId: string; span: AnchorSpan }): string {
  return `${anchor.messageId}#${anchor.span.source}:${anchor.span.offsetStart}-${anchor.span.offsetEnd}`;
}

export class AnnotationStore {
  private state: AnnotationStoreState = INITIAL_STATE;
  private readonly listeners = new Set<Listener>();

  getState(): AnnotationStoreState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  setConversationId(conversationId: string | null): void {
    if (this.state.conversationId === conversationId) return;
    this.state = {
      conversationId,
      bubble: null,
      annotations: {},
    };
    this.emit();
  }

  openBubble(input: {
    requestId: string;
    conversationId: string;
    anchor: Anchor;
    anchorPoint: AnchorPoint;
    capturedParentMessageText: string;
    capturedPrecedingUserMessageText: string | null;
  }): void {
    this.state = {
      ...this.state,
      bubble: {
        kind: "streaming",
        requestId: input.requestId,
        conversationId: input.conversationId,
        anchor: input.anchor,
        anchorPoint: input.anchorPoint,
        capturedParentMessageText: input.capturedParentMessageText,
        capturedPrecedingUserMessageText:
          input.capturedPrecedingUserMessageText,
        text: "",
      },
    };
    this.emit();
  }

  /**
   * Re-open an existing annotation's bubble in `complete` state. Used when
   * the user Alt-clicks a span that already has an annotation, or clicks
   * an existing pin.
   */
  openExistingAnnotation(input: {
    annotation: AnnotationDTO;
    anchorPoint: AnchorPoint;
  }): void {
    const conversationId = this.state.conversationId;
    if (!conversationId) return;
    this.state = {
      ...this.state,
      bubble: {
        kind: "complete",
        requestId: `replay_${input.annotation.messageId}_${input.annotation.span.offsetStart}`,
        conversationId,
        anchor: {
          messageId: input.annotation.messageId,
          span: input.annotation.span,
        },
        anchorPoint: input.anchorPoint,
        capturedParentMessageText: input.annotation.capturedParentMessageText,
        capturedPrecedingUserMessageText:
          input.annotation.capturedPrecedingUserMessageText,
        text: input.annotation.compressionText,
        metadata: {
          model: input.annotation.model,
          promptVersion: input.annotation.promptVersion,
          generatedAt: input.annotation.generatedAt,
        },
      },
    };
    this.emit();
  }

  appendChunk(requestId: string, delta: string): void {
    const bubble = this.state.bubble;
    if (!bubble || bubble.requestId !== requestId) return;
    if (bubble.kind !== "streaming") return;
    this.state = {
      ...this.state,
      bubble: { ...bubble, text: bubble.text + delta },
    };
    this.emit();
  }

  completeRequest(
    requestId: string,
    text: string,
    metadata: GenerationMetadata,
  ): void {
    const bubble = this.state.bubble;
    if (!bubble || bubble.requestId !== requestId) return;
    const completed: BubbleState = {
      kind: "complete",
      requestId,
      conversationId: bubble.conversationId,
      anchor: bubble.anchor,
      anchorPoint: bubble.anchorPoint,
      capturedParentMessageText: bubble.capturedParentMessageText,
      capturedPrecedingUserMessageText: bubble.capturedPrecedingUserMessageText,
      text,
      metadata,
    };
    const annotation: AnnotationDTO = {
      messageId: bubble.anchor.messageId,
      span: bubble.anchor.span,
      capturedParentMessageText: bubble.capturedParentMessageText,
      capturedPrecedingUserMessageText: bubble.capturedPrecedingUserMessageText,
      compressionText: text,
      model: metadata.model,
      promptVersion: metadata.promptVersion,
      generatedAt: metadata.generatedAt,
    };
    const key = anchorKey({
      messageId: annotation.messageId,
      span: annotation.span,
    });
    this.state = {
      ...this.state,
      bubble: completed,
      annotations: { ...this.state.annotations, [key]: annotation },
    };
    this.emit();
  }

  failRequest(
    requestId: string,
    classification: ErrorClassification,
    message: string,
    retryAfterMs?: number,
  ): void {
    const bubble = this.state.bubble;
    if (!bubble || bubble.requestId !== requestId) return;
    this.state = {
      ...this.state,
      bubble: {
        kind: "error",
        requestId,
        conversationId: bubble.conversationId,
        anchor: bubble.anchor,
        anchorPoint: bubble.anchorPoint,
        capturedParentMessageText: bubble.capturedParentMessageText,
        capturedPrecedingUserMessageText: bubble.capturedPrecedingUserMessageText,
        classification,
        message,
        ...(retryAfterMs != null ? { retryAfterMs } : {}),
      },
    };
    this.emit();
  }

  closeBubble(): void {
    if (!this.state.bubble) return;
    this.state = { ...this.state, bubble: null };
    this.emit();
  }

  saveAnnotation(annotation: AnnotationDTO): void {
    const key = anchorKey({
      messageId: annotation.messageId,
      span: annotation.span,
    });
    const annotations = { ...this.state.annotations, [key]: annotation };
    this.state = { ...this.state, annotations };
    this.emit();
  }

  removeAnnotation(messageId: string, span: AnchorSpan): void {
    const key = anchorKey({ messageId, span });
    if (!(key in this.state.annotations)) return;
    const { [key]: _removed, ...rest } = this.state.annotations;
    this.state = { ...this.state, annotations: rest };
    this.emit();
  }

  /**
   * Reset the current bubble back to a streaming state with a fresh
   * requestId. Anchor + captured-context snapshots are preserved so the
   * regenerated compression overwrites the same annotation on complete.
   *
   * Returns the captured-context payload the caller should re-send over
   * the CS↔SW port, or null when there's no bubble to regenerate.
   */
  restartBubble(newRequestId: string): {
    payload: {
      conversationId: string;
      parentMessageId: string;
      parentMessageText: string;
      precedingUserMessage: { messageId: string; text: string } | null;
      clickedSpan: AnchorSpan;
    };
  } | null {
    const bubble = this.state.bubble;
    if (!bubble) return null;
    this.state = {
      ...this.state,
      bubble: {
        kind: "streaming",
        requestId: newRequestId,
        conversationId: bubble.conversationId,
        anchor: bubble.anchor,
        anchorPoint: bubble.anchorPoint,
        capturedParentMessageText: bubble.capturedParentMessageText,
        capturedPrecedingUserMessageText:
          bubble.capturedPrecedingUserMessageText,
        text: "",
      },
    };
    this.emit();
    return {
      payload: {
        conversationId: bubble.conversationId,
        parentMessageId: bubble.anchor.messageId,
        parentMessageText: bubble.capturedParentMessageText,
        precedingUserMessage: bubble.capturedPrecedingUserMessageText
          ? {
              messageId: `${bubble.anchor.messageId}__preceding`,
              text: bubble.capturedPrecedingUserMessageText,
            }
          : null,
        clickedSpan: bubble.anchor.span,
      },
    };
  }

  /**
   * Remove the annotation backing the currently-open bubble (if any) and
   * close the bubble. Used by 06-08 delete from the bubble.
   */
  deleteCurrentAnnotation(): { messageId: string; span: AnchorSpan } | null {
    const bubble = this.state.bubble;
    if (!bubble) return null;
    const key = anchorKey({
      messageId: bubble.anchor.messageId,
      span: bubble.anchor.span,
    });
    const had = key in this.state.annotations;
    const annotations = had
      ? Object.fromEntries(
          Object.entries(this.state.annotations).filter(([k]) => k !== key),
        )
      : this.state.annotations;
    this.state = {
      ...this.state,
      bubble: null,
      annotations,
    };
    this.emit();
    return {
      messageId: bubble.anchor.messageId,
      span: bubble.anchor.span,
    };
  }

  /**
   * Find a saved annotation whose anchor overlaps the given one (same
   * messageId + same source + overlap above the configured threshold).
   * Returns the first match in iteration (insertion) order.
   */
  findOverlappingAnnotation(anchor: Anchor): AnnotationDTO | null {
    for (const a of Object.values(this.state.annotations)) {
      const stored: Anchor = {
        messageId: a.messageId,
        span: a.span,
      };
      if (anchorsOverlap(anchor, stored)) return a;
    }
    return null;
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}
