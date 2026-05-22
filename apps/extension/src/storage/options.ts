/**
 * Options storage. Only the service worker reads the API key; the side
 * panel and content script should only read model + debug toggles.
 *
 * Each option lives under its own `chrome.storage.local` key so partial
 * reads are cheap and writes don't need to round-trip the full record.
 */

export const MODELS = [
  { id: "claude-haiku-4-5", label: "Claude Haiku 4.5 (fast, low cost)" },
  { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6 (balanced)" },
] as const;

export type ModelId = (typeof MODELS)[number]["id"];

export const DEFAULT_MODEL: ModelId = "claude-haiku-4-5";

export interface DebugToggles {
  verboseLogging: boolean;
  showCapturedContext: boolean;
}

export const DEFAULT_DEBUG: DebugToggles = {
  verboseLogging: false,
  showCapturedContext: false,
};

const STORAGE_KEYS = {
  apiKey: "compress.apiKey",
  model: "compress.model",
  debug: "compress.debug",
  providerPreference: "compress.providerPreference",
} as const;

export const PROVIDER_PREFERENCES = ["auto", "anthropic", "builtin"] as const;
export type ProviderPreference = (typeof PROVIDER_PREFERENCES)[number];
export const DEFAULT_PROVIDER_PREFERENCE: ProviderPreference = "auto";

export function isProviderPreference(
  value: unknown,
): value is ProviderPreference {
  return (PROVIDER_PREFERENCES as readonly string[]).includes(value as string);
}

export const API_KEY_PREFIX = "sk-ant-" as const;

export function isAcceptableApiKey(value: string): boolean {
  return value.startsWith(API_KEY_PREFIX);
}

export function isModelId(value: unknown): value is ModelId {
  return MODELS.some((m) => m.id === value);
}

export async function hasApiKey(): Promise<boolean> {
  const record = await chrome.storage.local.get(STORAGE_KEYS.apiKey);
  return typeof record[STORAGE_KEYS.apiKey] === "string" &&
    (record[STORAGE_KEYS.apiKey] as string).length > 0;
}

export async function readApiKey(): Promise<string | null> {
  const record = await chrome.storage.local.get(STORAGE_KEYS.apiKey);
  const value = record[STORAGE_KEYS.apiKey];
  return typeof value === "string" && value.length > 0 ? value : null;
}

export async function saveApiKey(value: string): Promise<void> {
  if (value.length === 0) {
    await chrome.storage.local.remove(STORAGE_KEYS.apiKey);
    return;
  }
  await chrome.storage.local.set({ [STORAGE_KEYS.apiKey]: value });
}

export async function clearApiKey(): Promise<void> {
  await chrome.storage.local.remove(STORAGE_KEYS.apiKey);
}

export async function readModel(): Promise<ModelId> {
  const record = await chrome.storage.local.get(STORAGE_KEYS.model);
  const value = record[STORAGE_KEYS.model];
  return isModelId(value) ? value : DEFAULT_MODEL;
}

export async function saveModel(model: ModelId): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.model]: model });
}

export async function readDebug(): Promise<DebugToggles> {
  const record = await chrome.storage.local.get(STORAGE_KEYS.debug);
  const value = record[STORAGE_KEYS.debug];
  if (!isDebugToggles(value)) return DEFAULT_DEBUG;
  return value;
}

export async function saveDebug(toggles: DebugToggles): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.debug]: toggles });
}

function isDebugToggles(value: unknown): value is DebugToggles {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { verboseLogging?: unknown }).verboseLogging === "boolean" &&
    typeof (value as { showCapturedContext?: unknown }).showCapturedContext === "boolean"
  );
}

export async function readProviderPreference(): Promise<ProviderPreference> {
  const record = await chrome.storage.local.get(
    STORAGE_KEYS.providerPreference,
  );
  const value = record[STORAGE_KEYS.providerPreference];
  return isProviderPreference(value) ? value : DEFAULT_PROVIDER_PREFERENCE;
}

export async function saveProviderPreference(
  preference: ProviderPreference,
): Promise<void> {
  await chrome.storage.local.set({
    [STORAGE_KEYS.providerPreference]: preference,
  });
}

export const __storageKeys = STORAGE_KEYS;
