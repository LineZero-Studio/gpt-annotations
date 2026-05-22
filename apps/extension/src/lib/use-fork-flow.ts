import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ForkResponseDTO,
  SessionSnapshotDTO,
} from "@chatgpt-compress/api-contract";
import {
  ApiNotFoundError,
  ApiRateLimitedError,
  ApiUnreachableError,
  createApiClient,
  type ApiClient,
} from "../api/client";

/**
 * Story 07-05 fork-on-edit. The minimal MVP surface: an explicit
 * "Fork to my drafts" action on a loaded shared session. The shared
 * snapshot is forked verbatim (no inline edits yet); a follow-up wires
 * the new fork's slug as the active shared session.
 *
 * Once inline edits on loaded shared sessions ship (regenerate, delete
 * mid-bubble), they call `start()` with the modified snapshot to drop
 * into the same confirmation → POST /forks pipeline.
 */

export type ForkState =
  | { kind: "idle" }
  | { kind: "confirming"; parentSlug: string; snapshot: SessionSnapshotDTO }
  | { kind: "forking"; parentSlug: string; snapshot: SessionSnapshotDTO }
  | {
      kind: "forked";
      newSlug: string;
      record: ForkResponseDTO;
    }
  | {
      kind: "error";
      parentSlug: string;
      snapshot: SessionSnapshotDTO;
      message: string;
      retryable: boolean;
    };

export interface ForkFlow {
  state: ForkState;
  /** Open the confirmation dialog with the snapshot to fork. */
  start: (parentSlug: string, snapshot: SessionSnapshotDTO) => void;
  cancel: () => void;
  confirm: () => Promise<void>;
  dismiss: () => void;
}

export interface UseForkFlowOptions {
  client?: ApiClient;
}

export function useForkFlow(options: UseForkFlowOptions = {}): ForkFlow {
  const client = options.client ?? createApiClient();
  const [state, setState] = useState<ForkState>({ kind: "idle" });
  const stateRef = useRef<ForkState>(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const start = useCallback(
    (parentSlug: string, snapshot: SessionSnapshotDTO): void => {
      setState({ kind: "confirming", parentSlug, snapshot });
    },
    [],
  );

  const cancel = useCallback(() => setState({ kind: "idle" }), []);
  const dismiss = useCallback(() => setState({ kind: "idle" }), []);

  const confirm = useCallback(async (): Promise<void> => {
    const current = stateRef.current;
    if (current.kind !== "confirming" && current.kind !== "error") return;
    const parentSlug = current.parentSlug;
    const snapshot = current.snapshot;
    setState({ kind: "forking", parentSlug, snapshot });
    try {
      const record = await client.fork(parentSlug, snapshot);
      setState({ kind: "forked", newSlug: record.publicSlug, record });
    } catch (cause) {
      setState({
        kind: "error",
        parentSlug,
        snapshot,
        ...classifyForkError(cause),
      });
    }
  }, [client]);

  return { state, start, cancel, confirm, dismiss };
}

function classifyForkError(cause: unknown): {
  message: string;
  retryable: boolean;
} {
  if (cause instanceof ApiNotFoundError) {
    return {
      message:
        "The parent session no longer exists on the backend. The fork was not created.",
      retryable: false,
    };
  }
  if (cause instanceof ApiRateLimitedError) {
    return {
      message: "Share backend is rate-limiting; try again in a moment.",
      retryable: true,
    };
  }
  if (cause instanceof ApiUnreachableError) {
    return {
      message:
        "Couldn't reach the share backend. Check the URL in extension options.",
      retryable: true,
    };
  }
  return {
    message:
      cause instanceof Error && cause.message
        ? cause.message
        : "Forking failed for an unknown reason.",
    retryable: true,
  };
}
