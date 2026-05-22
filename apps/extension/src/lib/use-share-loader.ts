import { useCallback, useEffect, useState } from "react";
import type { LoadResponseDTO } from "@chatgpt-compress/api-contract";
import {
  ApiNotFoundError,
  ApiUnreachableError,
  createApiClient,
  type ApiClient,
} from "../api/client";
import { parseShareLink } from "./parse-share-link";

/**
 * Load flow state machine for the side panel.
 *
 *   idle ─── enter URL/slug + Load ──▶ loading
 *   loading ─── ok ─────────────────▶ loaded (read-only snapshot)
 *   loading ─── err ────────────────▶ error (retryable)
 *   loaded ─── close ───────────────▶ idle
 *
 * The loaded snapshot is held entirely in memory — no draft writes,
 * no annotations broadcast to the content script. Fork-on-edit (story
 * 07-05) layers on top of this state.
 */

export type LoadState =
  | { kind: "idle" }
  | { kind: "loading"; slug: string }
  | { kind: "loaded"; slug: string; record: LoadResponseDTO }
  | { kind: "error"; slug: string | null; message: string; retryable: boolean };

export interface ShareLoader {
  state: LoadState;
  load: (input: string) => Promise<void>;
  reload: () => Promise<void>;
  close: () => void;
  /** Programmatically open a slug — used by the auto-load-from-hash effect. */
  loadSlug: (slug: string) => Promise<void>;
}

export interface UseShareLoaderOptions {
  client?: ApiClient;
  /** Override the initial hash read for tests. */
  initialHash?: string;
}

export function useShareLoader(
  options: UseShareLoaderOptions = {},
): ShareLoader {
  const client = options.client ?? createApiClient();
  const [state, setState] = useState<LoadState>({ kind: "idle" });

  const loadSlug = useCallback(
    async (slug: string): Promise<void> => {
      setState({ kind: "loading", slug });
      try {
        const record = await client.load(slug);
        setState({ kind: "loaded", slug, record });
      } catch (cause) {
        setState({
          kind: "error",
          slug,
          ...classifyLoadError(cause),
        });
      }
    },
    [client],
  );

  const load = useCallback(
    async (input: string): Promise<void> => {
      const slug = parseShareLink(input);
      if (!slug) {
        setState({
          kind: "error",
          slug: null,
          message:
            "That doesn't look like a share link or session ID. Paste either a cmp_… ID or a share URL.",
          retryable: false,
        });
        return;
      }
      await loadSlug(slug);
    },
    [loadSlug],
  );

  const reload = useCallback(async (): Promise<void> => {
    const slug =
      state.kind === "loaded" || state.kind === "loading"
        ? state.slug
        : state.kind === "error"
          ? state.slug
          : null;
    if (!slug) return;
    await loadSlug(slug);
  }, [state, loadSlug]);

  const close = useCallback(() => setState({ kind: "idle" }), []);

  // Auto-load when the side panel opens with a #share=<slug> hash.
  useEffect(() => {
    const hash =
      options.initialHash ??
      (typeof window !== "undefined" ? window.location.hash : "");
    if (!hash) return;
    const slug = parseShareLink(hash);
    if (!slug) return;
    void loadSlug(slug);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { state, load, reload, close, loadSlug };
}

function classifyLoadError(cause: unknown): {
  message: string;
  retryable: boolean;
} {
  if (cause instanceof ApiNotFoundError) {
    return {
      message: "No shared session with that ID exists on the backend.",
      retryable: false,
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
        : "Loading the shared session failed.",
    retryable: true,
  };
}
