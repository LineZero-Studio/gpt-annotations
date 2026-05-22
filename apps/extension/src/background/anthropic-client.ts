import Anthropic from "@anthropic-ai/sdk";
import {
  COMPRESSION_PROMPT_VERSION,
  COMPRESSION_SYSTEM_PROMPT,
} from "../../../../human/compression-prompt";
import { readApiKey, readModel } from "../storage/options";
import { renderUserBlock, trimPayload } from "./compression-context";
import type {
  StreamCompressionOptions,
  StreamEvent,
} from "./stream-types";

const MAX_TOKENS = 256;

export type { StreamCompressionOptions, StreamEvent } from "./stream-types";

export class MissingApiKeyError extends Error {
  constructor() {
    super("Anthropic API key is not set");
    this.name = "MissingApiKeyError";
  }
}

export interface StreamCompressionDeps {
  readApiKey?: () => Promise<string | null>;
  readModel?: () => Promise<string>;
  createClient?: (apiKey: string) => AnthropicClientLike;
  now?: () => Date;
}

/**
 * Minimal interface the pipeline needs from the Anthropic client. Lets
 * tests inject a stub without pulling in the real SDK.
 */
export interface AnthropicClientLike {
  messages: {
    stream(
      params: Anthropic.MessageStreamParams,
      options?: { signal?: AbortSignal },
    ): AnthropicStreamLike;
  };
}

export interface AnthropicStreamLike {
  on(event: "text", listener: (delta: string) => void): this;
  finalMessage(): Promise<Anthropic.Message>;
}

/**
 * Stream a compression for the given context payload via Anthropic.
 * Throws MissingApiKeyError when no key is stored; callers decide whether
 * to fall back to the built-in provider.
 */
export async function* streamCompressionWithAnthropic(
  options: StreamCompressionOptions,
  deps: StreamCompressionDeps = {},
): AsyncGenerator<StreamEvent, void, void> {
  const getApiKey = deps.readApiKey ?? readApiKey;
  const getModel = deps.readModel ?? readModel;
  const makeClient = deps.createClient ?? defaultClientFactory;
  const now = deps.now ?? (() => new Date());

  const apiKey = await getApiKey();
  if (!apiKey) throw new MissingApiKeyError();

  const model = await getModel();
  const client = makeClient(apiKey);

  const trimmed = trimPayload(options.payload);
  const userContent = renderUserBlock(trimmed.payload);

  const stream = client.messages.stream(
    {
      model,
      max_tokens: MAX_TOKENS,
      system: [
        {
          type: "text",
          text: COMPRESSION_SYSTEM_PROMPT,
          // Caching is a no-op below the model's minimum cacheable prefix
          // (4096 tokens for Haiku 4.5, 2048 for Sonnet 4.6). Today's
          // prompt is well under that and won't trigger a cache write;
          // the hint stays so when the prompt is lengthened with examples
          // the cache will kick in automatically.
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: userContent }],
    },
    { signal: options.signal },
  );

  let buffer = "";
  stream.on("text", (delta) => {
    buffer += delta;
  });

  const queue: string[] = [];
  let resolveNext: (() => void) | null = null;
  let done = false;
  let streamError: unknown = null;

  stream.on("text", (delta) => {
    queue.push(delta);
    resolveNext?.();
  });

  const finalPromise = stream
    .finalMessage()
    .catch((error: unknown) => {
      streamError = error;
    })
    .finally(() => {
      done = true;
      resolveNext?.();
    });

  while (true) {
    while (queue.length > 0) {
      const delta = queue.shift()!;
      yield { type: "chunk", delta };
    }
    if (done) break;
    await new Promise<void>((resolve) => {
      resolveNext = resolve;
    });
    resolveNext = null;
  }

  await finalPromise;
  if (streamError) throw streamError;

  yield {
    type: "complete",
    text: buffer,
    metadata: {
      model,
      promptVersion: COMPRESSION_PROMPT_VERSION,
      generatedAt: now().toISOString(),
      ...(trimmed.truncated ? { truncated: true } : {}),
    },
  };
}

function defaultClientFactory(apiKey: string): AnthropicClientLike {
  return new Anthropic({
    apiKey,
    dangerouslyAllowBrowser: true,
  }) as AnthropicClientLike;
}

// Backwards-compat alias used by older imports.
export const streamCompression = streamCompressionWithAnthropic;
