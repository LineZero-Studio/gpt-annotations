import { uiDefaults } from "../../../../human/ui-defaults";
import type {
  AnnotationDTO,
  SessionMetadataDTO,
} from "@chatgpt-compress/api-contract";

/**
 * Local draft storage keyed by ChatGPT conversation ID.
 *
 * Layout:
 *   compress.drafts.index           : { [conversationId]: { updatedAt: ISO } }
 *   compress.drafts.<conversationId>: Draft
 *
 * Per-conversation keys keep individual writes cheap. The index lets us
 * implement LRU eviction without loading every draft.
 *
 * The UI "draft restored" indicator (per story 03-07 acceptance) lands
 * with the annotation list integration in epic 06.
 */

const INDEX_KEY = "compress.drafts.index" as const;
const DRAFT_KEY_PREFIX = "compress.drafts." as const;

export interface Draft {
  conversationId: string;
  metadata: SessionMetadataDTO;
  annotations: AnnotationDTO[];
  updatedAt: string;
}

interface IndexEntry {
  updatedAt: string;
}

type Index = Record<string, IndexEntry>;

function draftKey(conversationId: string): string {
  return `${DRAFT_KEY_PREFIX}${conversationId}`;
}

async function readIndex(): Promise<Index> {
  const record = await chrome.storage.local.get(INDEX_KEY);
  const value = record[INDEX_KEY];
  return isIndex(value) ? value : {};
}

async function writeIndex(index: Index): Promise<void> {
  await chrome.storage.local.set({ [INDEX_KEY]: index });
}

function isIndex(value: unknown): value is Index {
  if (typeof value !== "object" || value === null) return false;
  for (const v of Object.values(value)) {
    if (typeof v !== "object" || v === null) return false;
    if (typeof (v as IndexEntry).updatedAt !== "string") return false;
  }
  return true;
}

function isDraft(value: unknown): value is Draft {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Draft).conversationId === "string" &&
    Array.isArray((value as Draft).annotations) &&
    typeof (value as Draft).updatedAt === "string"
  );
}

export async function readDraft(conversationId: string): Promise<Draft | null> {
  const key = draftKey(conversationId);
  const record = await chrome.storage.local.get(key);
  return isDraft(record[key]) ? (record[key] as Draft) : null;
}

export interface DraftSummary {
  conversationId: string;
  updatedAt: string;
}

export async function listDrafts(): Promise<DraftSummary[]> {
  const index = await readIndex();
  return Object.entries(index)
    .map(([conversationId, entry]) => ({
      conversationId,
      updatedAt: entry.updatedAt,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveDraft(draft: Draft): Promise<void> {
  const stored: Draft = { ...draft };
  const index = await readIndex();
  index[stored.conversationId] = { updatedAt: stored.updatedAt };

  await chrome.storage.local.set({ [draftKey(stored.conversationId)]: stored });

  await applyLruEviction(index);
  await writeIndex(index);
}

export async function deleteDraft(conversationId: string): Promise<void> {
  await chrome.storage.local.remove(draftKey(conversationId));
  const index = await readIndex();
  if (conversationId in index) {
    delete index[conversationId];
    await writeIndex(index);
  }
}

async function applyLruEviction(index: Index): Promise<void> {
  const cap = uiDefaults.drafts.maxStoredConversations;
  const entries = Object.entries(index).sort(
    ([, a], [, b]) => a.updatedAt.localeCompare(b.updatedAt),
  );
  while (entries.length > cap) {
    const oldest = entries.shift();
    if (!oldest) break;
    const [conversationId] = oldest;
    await chrome.storage.local.remove(draftKey(conversationId));
    delete index[conversationId];
  }
}

// ---------- Debounced writer ----------

export interface DraftWriter {
  enqueue(draft: Draft): void;
  flush(conversationId?: string): Promise<void>;
  dispose(): void;
}

interface PendingWrite {
  timer: ReturnType<typeof setTimeout>;
  draft: Draft;
}

/**
 * Wraps `saveDraft` with per-conversation debouncing. Callers fire
 * `enqueue` on every in-memory mutation; the writer coalesces them.
 */
export function createDraftWriter(
  debounceMs: number = uiDefaults.drafts.debounceMs,
): DraftWriter {
  const pending = new Map<string, PendingWrite>();

  const flushOne = async (conversationId: string): Promise<void> => {
    const entry = pending.get(conversationId);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(conversationId);
    await saveDraft(entry.draft);
  };

  return {
    enqueue(draft: Draft): void {
      const existing = pending.get(draft.conversationId);
      if (existing) clearTimeout(existing.timer);
      const timer = setTimeout(() => {
        void flushOne(draft.conversationId);
      }, debounceMs);
      pending.set(draft.conversationId, { timer, draft });
    },
    async flush(conversationId?: string): Promise<void> {
      if (conversationId != null) {
        await flushOne(conversationId);
        return;
      }
      const ids = Array.from(pending.keys());
      for (const id of ids) await flushOne(id);
    },
    dispose(): void {
      for (const entry of pending.values()) clearTimeout(entry.timer);
      pending.clear();
    },
  };
}

export const __storageKeys = { INDEX_KEY, DRAFT_KEY_PREFIX };
