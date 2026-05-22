import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AnnotationDTO,
  SessionSnapshotDTO,
} from "@chatgpt-compress/api-contract";
import {
  ApiNotFoundError,
  ApiPayloadTooLargeError,
  ApiRateLimitedError,
  ApiResponseShapeError,
  ApiServerError,
  ApiUnreachableError,
  ApiValidationError,
  createApiClient,
  type ApiClient,
} from "../api/client";

/**
 * Side-panel share flow state machine.
 *
 *   idle ─── click Share ──▶ preview
 *   preview ─── cancel ────▶ idle
 *   preview ─── publish ──▶ publishing
 *   publishing ─── ok ────▶ published (carries slug + share URL)
 *   publishing ─── err ──▶ error (retryable)
 *
 * The shared session, once published, remains visible until the user
 * dismisses it — the local draft is unchanged and remains editable
 * (architecture.md "Forking Behavior": post-share edits create a local
 * draft fork rather than mutating the published snapshot).
 */

export type ShareState =
  | { kind: "idle" }
  | {
      kind: "preview";
      snapshot: SessionSnapshotDTO;
    }
  | {
      kind: "publishing";
      snapshot: SessionSnapshotDTO;
    }
  | {
      kind: "published";
      slug: string;
      extensionUrl: string;
      conversationUrl: string;
    }
  | {
      kind: "error";
      message: string;
      retryable: boolean;
      snapshot: SessionSnapshotDTO;
    };

export interface ShareInputs {
  annotations: AnnotationDTO[];
  conversationId: string | null;
  conversationUrl: string | null;
  pageTitle: string | null;
}

export interface UseShareFlowOptions {
  client?: ApiClient;
  buildSnapshot?: (inputs: ShareInputs) => SessionSnapshotDTO | null;
  /**
   * Override how the extension URL is constructed. Defaults to
   * `chrome-extension://<id>/sidepanel.html#share=<slug>` so the side
   * panel can load it directly. Production builds with a hosted landing
   * page would swap this for a public https URL.
   */
  formatExtensionUrl?: (slug: string) => string;
}

export interface ShareFlow {
  state: ShareState;
  open: () => void;
  cancel: () => void;
  publish: () => Promise<void>;
  dismiss: () => void;
  canShare: boolean;
  shareDisabledReason: string | null;
}

/**
 * Hook usable from the side panel. Wires the API client + snapshot
 * construction into a small state machine. Call sites:
 *
 *   const share = useShareFlow({ annotations, conversationId, ... })
 *   <button onClick={share.open} disabled={!share.canShare}>Share</button>
 *
 * The UI renders the modal + result card based on `share.state`.
 */
export function useShareFlow(
  inputs: ShareInputs,
  options: UseShareFlowOptions = {},
): ShareFlow {
  const client = options.client ?? createApiClient();
  const build = options.buildSnapshot ?? defaultBuildSnapshot;
  const formatUrl = options.formatExtensionUrl ?? defaultFormatExtensionUrl;
  const [state, setState] = useState<ShareState>({ kind: "idle" });

  const draftSnapshot = useMemo(() => build(inputs), [build, inputs]);
  const { canShare, shareDisabledReason } = computeShareReadiness(
    inputs.annotations,
    inputs.conversationId,
  );

  const open = useCallback(() => {
    if (!draftSnapshot) return;
    setState({ kind: "preview", snapshot: draftSnapshot });
  }, [draftSnapshot]);

  const cancel = useCallback(() => {
    setState({ kind: "idle" });
  }, []);

  const dismiss = useCallback(() => {
    setState({ kind: "idle" });
  }, []);

  const stateRef = useRef<ShareState>(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const publish = useCallback(async () => {
    const current = stateRef.current;
    if (current.kind !== "preview" && current.kind !== "error") return;
    const snapshot = current.snapshot;
    setState({ kind: "publishing", snapshot });
    try {
      const response = await client.publish(snapshot);
      setState({
        kind: "published",
        slug: response.publicSlug,
        extensionUrl: formatUrl(response.publicSlug),
        conversationUrl: snapshot.metadata.chatgptConversationUrl,
      });
    } catch (cause) {
      const classified = classifyApiError(cause);
      setState({
        kind: "error",
        message: classified.message,
        retryable: classified.retryable,
        snapshot,
      });
    }
  }, [client, formatUrl]);

  return {
    state,
    open,
    cancel,
    dismiss,
    publish,
    canShare,
    shareDisabledReason,
  };
}

function computeShareReadiness(
  annotations: AnnotationDTO[],
  conversationId: string | null,
): { canShare: boolean; shareDisabledReason: string | null } {
  if (conversationId == null) {
    return {
      canShare: false,
      shareDisabledReason: "Open a ChatGPT conversation to share annotations.",
    };
  }
  if (annotations.length === 0) {
    return {
      canShare: false,
      shareDisabledReason:
        "Add at least one annotation before sharing this session.",
    };
  }
  return { canShare: true, shareDisabledReason: null };
}

function defaultBuildSnapshot(
  inputs: ShareInputs,
): SessionSnapshotDTO | null {
  if (inputs.conversationId == null) return null;
  if (inputs.annotations.length === 0) return null;
  const w = typeof window !== "undefined" ? window : null;
  return {
    metadata: {
      chatgptConversationId: inputs.conversationId,
      chatgptConversationUrl:
        inputs.conversationUrl ??
        `https://chatgpt.com/c/${inputs.conversationId}`,
      pageTitle: inputs.pageTitle ?? "",
      viewportWidth: w?.innerWidth ?? 1440,
      viewportHeight: w?.innerHeight ?? 900,
      devicePixelRatio: w?.devicePixelRatio ?? 1,
      extensionVersion: readExtensionVersion(),
      capturedAt: new Date().toISOString(),
    },
    annotations: inputs.annotations,
  };
}

function readExtensionVersion(): string {
  try {
    return chrome.runtime.getManifest?.()?.version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function defaultFormatExtensionUrl(slug: string): string {
  const id =
    typeof chrome !== "undefined" && chrome.runtime?.id
      ? chrome.runtime.id
      : "extension";
  return `chrome-extension://${id}/sidepanel.html#share=${encodeURIComponent(slug)}`;
}

interface ClassifiedError {
  message: string;
  retryable: boolean;
}

function classifyApiError(cause: unknown): ClassifiedError {
  if (cause instanceof ApiUnreachableError) {
    return {
      message:
        "Couldn't reach the share backend. Check your connection or the backend URL in options.",
      retryable: true,
    };
  }
  if (cause instanceof ApiRateLimitedError) {
    const seconds = cause.retryAfterMs
      ? Math.ceil(cause.retryAfterMs / 1000)
      : null;
    return {
      message: seconds
        ? `Share backend is rate-limiting; try again in ${seconds}s.`
        : "Share backend is rate-limiting; try again in a moment.",
      retryable: true,
    };
  }
  if (cause instanceof ApiPayloadTooLargeError) {
    return {
      message:
        "This snapshot is too large for the share backend. Delete some annotations and try again.",
      retryable: false,
    };
  }
  if (cause instanceof ApiValidationError) {
    return {
      message:
        "The share backend rejected this draft. The captured snapshots may be malformed.",
      retryable: false,
    };
  }
  if (cause instanceof ApiResponseShapeError) {
    return {
      message:
        "The share backend responded but the response was malformed. This is a bug.",
      retryable: true,
    };
  }
  if (cause instanceof ApiServerError) {
    return {
      message: "Share backend is down right now. Try again in a moment.",
      retryable: true,
    };
  }
  if (cause instanceof ApiNotFoundError) {
    return {
      message: "Share backend reported a not-found error.",
      retryable: false,
    };
  }
  return {
    message:
      cause instanceof Error && cause.message
        ? cause.message
        : "Sharing failed for an unknown reason.",
    retryable: true,
  };
}
