import {
  COMPRESSION_PROMPT_VERSION,
  COMPRESSION_SYSTEM_PROMPT,
} from "../../../../human/compression-prompt";
import type { CompressionContextPayload } from "../messaging/cs-sw";
import { renderUserBlock, trimPayload } from "./compression-context";
import type { StreamCompressionOptions, StreamEvent } from "./stream-types";

/**
 * Provider: Chrome's on-device LanguageModel (Gemini Nano). Free, runs in
 * the browser, no API key required, no network for the model itself.
 *
 * Available in Chrome 138+ (stable) and current Canary builds. The API
 * surface still moves between Chrome versions; we touch only the parts
 * that have been stable since the Origin Trial wrapped up in 2025:
 *   LanguageModel.availability()
 *   LanguageModel.create({ systemPrompts, temperature, topK, signal, monitor })
 *   session.promptStreaming(input, { signal })  → AsyncIterable<string>
 *   session.destroy()
 *
 * Older Chrome that doesn't expose `LanguageModel` (or returns "unavailable")
 * fails with BuiltinUnavailableError so the pipeline can route the user
 * back to the Anthropic path or surface a clear "this browser can't run
 * the built-in model" error.
 */

const BUILTIN_MODEL_ID = "chrome-builtin-language-model" as const;

export class BuiltinUnavailableError extends Error {
  readonly reason:
    | "no-api"
    | "unavailable"
    | "downloading"
    | "downloadable"
    | "unknown";
  constructor(reason: BuiltinUnavailableError["reason"], message: string) {
    super(message);
    this.name = "BuiltinUnavailableError";
    this.reason = reason;
  }
}

interface LanguageModelLike {
  availability(): Promise<string>;
  create(options: BuiltinCreateOptions): Promise<BuiltinSession>;
}

interface BuiltinCreateOptions {
  // Different Chrome builds have used both `systemPrompt: string` and
  // `initialPrompts: [{role: "system", content}]`. Pass both — Chrome
  // ignores the one it doesn't know.
  systemPrompt?: string;
  initialPrompts?: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  temperature?: number;
  topK?: number;
  signal?: AbortSignal;
}

interface BuiltinSession {
  promptStreaming(
    input: string,
    options?: { signal?: AbortSignal },
  ): AsyncIterable<string> | ReadableStream<string>;
  destroy(): void;
}

function getLanguageModel(): LanguageModelLike | null {
  const lm = (globalThis as { LanguageModel?: LanguageModelLike }).LanguageModel;
  return lm ?? null;
}

export async function builtinAvailability(): Promise<
  "available" | "downloadable" | "downloading" | "unavailable" | "no-api"
> {
  const lm = getLanguageModel();
  if (!lm) return "no-api";
  try {
    const result = await lm.availability();
    if (result === "available" || result === "readily") return "available";
    if (result === "downloadable" || result === "after-download") return "downloadable";
    if (result === "downloading") return "downloading";
    return "unavailable";
  } catch {
    return "unavailable";
  }
}

interface BuiltinStreamDeps {
  now?: () => Date;
}

export async function* streamCompressionWithBuiltin(
  options: StreamCompressionOptions,
  deps: BuiltinStreamDeps = {},
): AsyncGenerator<StreamEvent, void, void> {
  const lm = getLanguageModel();
  if (!lm) {
    throw new BuiltinUnavailableError(
      "no-api",
      "This Chrome build doesn't expose the on-device LanguageModel API.",
    );
  }

  const availability = await builtinAvailability();
  if (availability === "no-api" || availability === "unavailable") {
    throw new BuiltinUnavailableError(
      availability === "no-api" ? "no-api" : "unavailable",
      "The on-device model isn't available on this device. Add an Anthropic API key in extension options to keep compressing.",
    );
  }
  if (availability === "downloading") {
    throw new BuiltinUnavailableError(
      "downloading",
      "The on-device model is still downloading. Try again in a few minutes, or add an Anthropic API key.",
    );
  }
  if (availability === "downloadable") {
    throw new BuiltinUnavailableError(
      "downloadable",
      "The on-device model hasn't been downloaded yet. Open chrome://components, update \"Optimization Guide On Device Model\", or add an Anthropic API key.",
    );
  }

  const trimmed = trimPayload(options.payload);
  const userContent = renderUserBlock(trimmed.payload);
  const now = deps.now ?? (() => new Date());

  const session = await lm.create({
    systemPrompt: COMPRESSION_SYSTEM_PROMPT,
    initialPrompts: [{ role: "system", content: COMPRESSION_SYSTEM_PROMPT }],
    temperature: 0.3,
    topK: 3,
    signal: options.signal,
  });

  try {
    const raw = session.promptStreaming(userContent, { signal: options.signal });
    let cumulative = "";
    for await (const chunk of toAsyncIterable(raw)) {
      // Chrome has shipped both delta-chunks and cumulative-chunks at
      // different points. Compute the delta defensively so we yield only
      // the new text either way.
      let delta: string;
      if (typeof chunk === "string" && chunk.startsWith(cumulative)) {
        delta = chunk.slice(cumulative.length);
        cumulative = chunk;
      } else {
        delta = chunk;
        cumulative += chunk;
      }
      if (delta.length > 0) {
        yield { type: "chunk", delta };
      }
    }

    yield {
      type: "complete",
      text: cumulative,
      metadata: {
        model: BUILTIN_MODEL_ID,
        promptVersion: COMPRESSION_PROMPT_VERSION,
        generatedAt: now().toISOString(),
        ...(trimmed.truncated ? { truncated: true } : {}),
      },
    };
  } finally {
    try {
      session.destroy();
    } catch {
      // ignore — the session may already be torn down on abort
    }
  }
}

async function* toAsyncIterable(
  source: AsyncIterable<string> | ReadableStream<string>,
): AsyncGenerator<string, void, void> {
  if (Symbol.asyncIterator in (source as object)) {
    for await (const chunk of source as AsyncIterable<string>) yield chunk;
    return;
  }
  const reader = (source as ReadableStream<string>).getReader();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value !== undefined) yield value;
    }
  } finally {
    reader.releaseLock();
  }
}

export const __internals = {
  BUILTIN_MODEL_ID,
  getLanguageModel,
};
