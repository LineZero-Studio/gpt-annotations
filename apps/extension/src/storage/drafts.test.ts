import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnnotationDTO, SessionMetadataDTO } from "@chatgpt-compress/api-contract";
import {
  __storageKeys,
  createDraftWriter,
  deleteDraft,
  listDrafts,
  readDraft,
  saveDraft,
  type Draft,
} from "./drafts";

interface FakeStorage {
  data: Record<string, unknown>;
}

function installChromeStorageMock(): FakeStorage {
  const state: FakeStorage = { data: {} };
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: vi.fn(async (key?: string | string[]) => {
          if (typeof key === "string") {
            return key in state.data ? { [key]: state.data[key] } : {};
          }
          if (Array.isArray(key)) {
            const result: Record<string, unknown> = {};
            for (const k of key) if (k in state.data) result[k] = state.data[k];
            return result;
          }
          return { ...state.data };
        }),
        set: vi.fn(async (entries: Record<string, unknown>) => {
          Object.assign(state.data, entries);
        }),
        remove: vi.fn(async (key: string | string[]) => {
          const keys = Array.isArray(key) ? key : [key];
          for (const k of keys) delete state.data[k];
        }),
      },
    },
  });
  return state;
}

function makeAnnotation(): AnnotationDTO {
  return {
    messageId: "msg_1",
    span: { offsetStart: 0, offsetEnd: 5, text: "Hello", source: "markdown" },
    capturedParentMessageText: "Hello world",
    capturedPrecedingUserMessageText: null,
    compressionText: "greet",
    model: "claude-haiku-4-5",
    promptVersion: "1",
    generatedAt: "2026-05-18T08:00:00.000Z",
  };
}

function makeMetadata(): SessionMetadataDTO {
  return {
    chatgptConversationId: "convX",
    chatgptConversationUrl: "https://chatgpt.com/c/convX",
    pageTitle: "Demo",
    viewportWidth: 1440,
    viewportHeight: 900,
    devicePixelRatio: 2,
    extensionVersion: "0.1.0",
    capturedAt: "2026-05-18T08:00:00.000Z",
  };
}

function makeDraft(conversationId: string, updatedAt: string): Draft {
  return {
    conversationId,
    metadata: { ...makeMetadata(), chatgptConversationId: conversationId },
    annotations: [makeAnnotation()],
    updatedAt,
  };
}

let storage: FakeStorage;

beforeEach(() => {
  storage = installChromeStorageMock();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("drafts: read / save / delete", () => {
  it("readDraft returns null when nothing is stored", async () => {
    expect(await readDraft("convX")).toBeNull();
  });

  it("saveDraft + readDraft round-trip", async () => {
    const draft = makeDraft("convX", "2026-05-18T08:01:00.000Z");
    await saveDraft(draft);
    const loaded = await readDraft("convX");
    expect(loaded?.conversationId).toBe("convX");
    expect(loaded?.annotations).toHaveLength(1);
  });

  it("saveDraft updates the index entry", async () => {
    await saveDraft(makeDraft("convX", "2026-05-18T08:01:00.000Z"));
    const list = await listDrafts();
    expect(list).toEqual([
      { conversationId: "convX", updatedAt: "2026-05-18T08:01:00.000Z" },
    ]);
  });

  it("listDrafts sorts newest-first", async () => {
    await saveDraft(makeDraft("convA", "2026-05-18T08:01:00.000Z"));
    await saveDraft(makeDraft("convB", "2026-05-18T08:02:00.000Z"));
    await saveDraft(makeDraft("convC", "2026-05-18T08:00:30.000Z"));
    expect((await listDrafts()).map((d) => d.conversationId)).toEqual([
      "convB",
      "convA",
      "convC",
    ]);
  });

  it("deleteDraft removes both the data and the index entry", async () => {
    await saveDraft(makeDraft("convX", "2026-05-18T08:01:00.000Z"));
    await deleteDraft("convX");
    expect(await readDraft("convX")).toBeNull();
    expect(await listDrafts()).toEqual([]);
  });
});

describe("LRU eviction", () => {
  it("evicts the oldest entries when count exceeds the cap", async () => {
    // Cap is 50 per human/ui-defaults; using a small custom set.
    for (let i = 0; i < 55; i++) {
      const updatedAt = new Date(
        Date.parse("2026-05-18T00:00:00.000Z") + i * 1000,
      ).toISOString();
      await saveDraft(makeDraft(`conv-${i.toString().padStart(2, "0")}`, updatedAt));
    }
    const list = await listDrafts();
    expect(list).toHaveLength(50);
    // The five oldest (conv-00 .. conv-04) should be gone.
    expect(list.find((d) => d.conversationId === "conv-00")).toBeUndefined();
    expect(list.find((d) => d.conversationId === "conv-04")).toBeUndefined();
    expect(list.find((d) => d.conversationId === "conv-05")).toBeDefined();
    // The evicted draft records are also gone.
    expect(await readDraft("conv-00")).toBeNull();
  });
});

describe("createDraftWriter (debounced)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("coalesces rapid enqueues into a single write", async () => {
    const writer = createDraftWriter(50);
    writer.enqueue(makeDraft("convX", "2026-05-18T08:00:00.000Z"));
    writer.enqueue(makeDraft("convX", "2026-05-18T08:00:01.000Z"));
    writer.enqueue(makeDraft("convX", "2026-05-18T08:00:02.000Z"));

    expect(storage.data[`${__storageKeys.DRAFT_KEY_PREFIX}convX`]).toBeUndefined();

    await vi.advanceTimersByTimeAsync(60);
    // Microtask drain so the saveDraft promise resolves.
    await Promise.resolve();
    await Promise.resolve();

    const stored = storage.data[`${__storageKeys.DRAFT_KEY_PREFIX}convX`] as Draft;
    expect(stored.updatedAt).toBe("2026-05-18T08:00:02.000Z");
    writer.dispose();
  });

  it("flush(conversationId) writes immediately", async () => {
    const writer = createDraftWriter(50);
    writer.enqueue(makeDraft("convX", "2026-05-18T08:00:00.000Z"));
    await writer.flush("convX");
    const stored = storage.data[`${__storageKeys.DRAFT_KEY_PREFIX}convX`] as Draft;
    expect(stored).toBeDefined();
    writer.dispose();
  });

  it("dispose cancels pending writes", async () => {
    const writer = createDraftWriter(50);
    writer.enqueue(makeDraft("convX", "2026-05-18T08:00:00.000Z"));
    writer.dispose();
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    expect(storage.data[`${__storageKeys.DRAFT_KEY_PREFIX}convX`]).toBeUndefined();
  });
});
