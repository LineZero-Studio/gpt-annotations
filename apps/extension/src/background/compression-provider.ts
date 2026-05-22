import {
  hasApiKey,
  readProviderPreference,
  type ProviderPreference,
} from "../storage/options";
import {
  MissingApiKeyError,
  streamCompressionWithAnthropic,
  type StreamCompressionDeps,
} from "./anthropic-client";
import {
  BuiltinUnavailableError,
  builtinAvailability,
  streamCompressionWithBuiltin,
} from "./builtin-llm-client";
import type {
  StreamCompressionOptions,
  StreamEvent,
} from "./stream-types";

/**
 * Decides which provider serves a given compression request. The choice
 * is driven by:
 *   - user preference in options (auto / anthropic / builtin)
 *   - whether an Anthropic key is present
 *   - whether Chrome's on-device LanguageModel is available
 *
 * Auto policy: prefer Anthropic when a key is set, otherwise fall back to
 * the built-in model. Either explicit mode skips the fallback and surfaces
 * a clear error so the user knows why nothing happened.
 */

export type ProviderChoice = "anthropic" | "builtin";

export type NoProviderReason =
  | "no-anthropic-key"
  | "builtin-unavailable"
  | "preference-anthropic-without-key"
  | "preference-builtin-unavailable";

export class NoProviderError extends Error {
  readonly reason: NoProviderReason;
  constructor(reason: NoProviderReason, message: string) {
    super(message);
    this.name = "NoProviderError";
    this.reason = reason;
  }
}

interface SelectProviderDeps {
  hasApiKey?: () => Promise<boolean>;
  readPreference?: () => Promise<ProviderPreference>;
  isBuiltinReady?: () => Promise<boolean>;
}

export async function selectProvider(
  deps: SelectProviderDeps = {},
): Promise<ProviderChoice> {
  const checkKey = deps.hasApiKey ?? hasApiKey;
  const preference = await (deps.readPreference ?? readProviderPreference)();
  const builtinReady = deps.isBuiltinReady ?? defaultBuiltinReady;

  if (preference === "anthropic") {
    if (await checkKey()) return "anthropic";
    throw new NoProviderError(
      "preference-anthropic-without-key",
      "Anthropic mode selected, but no API key is set. Open extension options to add one.",
    );
  }

  if (preference === "builtin") {
    if (await builtinReady()) return "builtin";
    throw new NoProviderError(
      "preference-builtin-unavailable",
      "Built-in mode selected, but the on-device model isn't available in this browser.",
    );
  }

  // auto
  if (await checkKey()) return "anthropic";
  if (await builtinReady()) return "builtin";
  throw new NoProviderError(
    "no-anthropic-key",
    "No Anthropic API key set and the built-in model isn't available. Add a key in extension options.",
  );
}

async function defaultBuiltinReady(): Promise<boolean> {
  const status = await builtinAvailability();
  return status === "available";
}

export interface StreamDeps {
  anthropic?: StreamCompressionDeps;
  // Provider selection overrides for tests.
  hasApiKey?: () => Promise<boolean>;
  readPreference?: () => Promise<ProviderPreference>;
  isBuiltinReady?: () => Promise<boolean>;
  // Override the actual stream implementations for tests.
  streamWithAnthropic?: typeof streamCompressionWithAnthropic;
  streamWithBuiltin?: typeof streamCompressionWithBuiltin;
}

/**
 * Top-level streaming entry point used by the pipeline. Picks a provider,
 * runs the stream, and re-throws provider-specific errors so the existing
 * classifier (error-classification.ts) can map them to bubble surfaces.
 *
 * In auto mode, missing-key + builtin-unavailable both surface as a
 * NoProviderError; the pipeline classifies these as a single "no provider"
 * error and points the user to options.
 */
export async function* streamCompression(
  options: StreamCompressionOptions,
  deps: StreamDeps = {},
): AsyncGenerator<StreamEvent, void, void> {
  const provider = await selectProvider({
    ...(deps.hasApiKey ? { hasApiKey: deps.hasApiKey } : {}),
    ...(deps.readPreference ? { readPreference: deps.readPreference } : {}),
    ...(deps.isBuiltinReady ? { isBuiltinReady: deps.isBuiltinReady } : {}),
  });

  if (provider === "anthropic") {
    const runner = deps.streamWithAnthropic ?? streamCompressionWithAnthropic;
    yield* runner(options, deps.anthropic ?? {});
    return;
  }

  const runner = deps.streamWithBuiltin ?? streamCompressionWithBuiltin;
  yield* runner(options);
}

// Re-exports for callers that want to import error types from a single place.
export { BuiltinUnavailableError, MissingApiKeyError };
