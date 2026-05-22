import { uiDefaults } from "../../../../human/ui-defaults";
import type {
  CompressionContextPayload,
  ErrorClassification,
  GenerationMetadata,
} from "../messaging/cs-sw";

/**
 * Persisted record of an in-flight or completed LLM request. The side
 * panel queries these on open so a stream completed while the panel was
 * closed isn't lost (per architecture.md "Service Worker Lifecycle").
 *
 * Lifecycle:
 *   start-compression  → status: "in-flight"  (record created)
 *   stream complete    → status: "complete"   (text + metadata filled in)
 *   stream errored     → status: "error"      (classification + message)
 *   cancel-compression → record deleted
 *   ttl elapsed        → record pruned by sweep
 */

const RECORD_KEY_PREFIX = "compress.inflight." as const;

export type InflightStatus = "in-flight" | "complete" | "error";

export interface InflightRecord {
  requestId: string;
  conversationId: string;
  status: InflightStatus;
  startedAt: string;
  payload: CompressionContextPayload;
  text?: string;
  metadata?: GenerationMetadata;
  errorClassification?: ErrorClassification;
  errorMessage?: string;
  retryAfterMs?: number;
  completedAt?: string;
}

function recordKey(requestId: string): string {
  return `${RECORD_KEY_PREFIX}${requestId}`;
}

export async function startRecord(
  requestId: string,
  conversationId: string,
  payload: CompressionContextPayload,
): Promise<void> {
  const record: InflightRecord = {
    requestId,
    conversationId,
    status: "in-flight",
    startedAt: new Date().toISOString(),
    payload,
  };
  await chrome.storage.local.set({ [recordKey(requestId)]: record });
}

export async function completeRecord(
  requestId: string,
  text: string,
  metadata: GenerationMetadata,
): Promise<void> {
  const current = await readRecord(requestId);
  if (!current) return;
  const updated: InflightRecord = {
    ...current,
    status: "complete",
    text,
    metadata,
    completedAt: new Date().toISOString(),
  };
  await chrome.storage.local.set({ [recordKey(requestId)]: updated });
}

export async function failRecord(
  requestId: string,
  classification: ErrorClassification,
  message: string,
  retryAfterMs?: number,
): Promise<void> {
  const current = await readRecord(requestId);
  if (!current) return;
  const updated: InflightRecord = {
    ...current,
    status: "error",
    errorClassification: classification,
    errorMessage: message,
    completedAt: new Date().toISOString(),
    ...(retryAfterMs != null ? { retryAfterMs } : {}),
  };
  await chrome.storage.local.set({ [recordKey(requestId)]: updated });
}

export async function deleteRecord(requestId: string): Promise<void> {
  await chrome.storage.local.remove(recordKey(requestId));
}

export async function readRecord(
  requestId: string,
): Promise<InflightRecord | null> {
  const key = recordKey(requestId);
  const stored = await chrome.storage.local.get(key);
  return isRecord(stored[key]) ? (stored[key] as InflightRecord) : null;
}

export async function listRecords(): Promise<InflightRecord[]> {
  const all = await chrome.storage.local.get(null);
  const records: InflightRecord[] = [];
  for (const [key, value] of Object.entries(all)) {
    if (!key.startsWith(RECORD_KEY_PREFIX)) continue;
    if (isRecord(value)) records.push(value);
  }
  return records;
}

/**
 * Remove records older than the configured TTL. Run on SW startup so
 * dead records from previous service-worker lifetimes are cleaned up.
 */
export async function pruneOldRecords(
  now: number = Date.now(),
  ttlMs: number = uiDefaults.inflight.resultRecordTtlMs,
): Promise<number> {
  const records = await listRecords();
  const stale = records.filter((r) => {
    const completedAtMs = r.completedAt
      ? Date.parse(r.completedAt)
      : Date.parse(r.startedAt);
    return now - completedAtMs > ttlMs;
  });
  if (stale.length === 0) return 0;
  const keys = stale.map((r) => recordKey(r.requestId));
  await chrome.storage.local.remove(keys);
  return stale.length;
}

function isRecord(value: unknown): value is InflightRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as InflightRecord).requestId === "string" &&
    typeof (value as InflightRecord).conversationId === "string" &&
    typeof (value as InflightRecord).status === "string"
  );
}

export const __storageKeys = { RECORD_KEY_PREFIX };
