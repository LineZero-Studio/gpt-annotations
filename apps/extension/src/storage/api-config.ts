/**
 * API base URL for the Hono backend (publish/load/fork endpoints).
 *
 * Stored in chrome.storage.local under compress.apiBaseUrl. Defaults to
 * the local dev server. Production builds would persist the deployed
 * Vercel URL here once the backend is live.
 *
 * We use a stored value rather than a build-time constant so the same
 * extension build can talk to local dev, staging, or production by
 * flipping the options-page field — no rebuild required.
 */

const STORAGE_KEY = "compress.apiBaseUrl" as const;
export const DEFAULT_API_BASE_URL = "http://localhost:8787" as const;

export async function readApiBaseUrl(): Promise<string> {
  const record = await chrome.storage.local.get(STORAGE_KEY);
  const value = record[STORAGE_KEY];
  return typeof value === "string" && value.length > 0
    ? value
    : DEFAULT_API_BASE_URL;
}

export async function saveApiBaseUrl(value: string): Promise<void> {
  const trimmed = value.trim().replace(/\/$/, "");
  if (trimmed.length === 0) {
    await chrome.storage.local.remove(STORAGE_KEY);
    return;
  }
  await chrome.storage.local.set({ [STORAGE_KEY]: trimmed });
}

export function isLikelyValidBaseUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export const __storageKeys = { STORAGE_KEY };
