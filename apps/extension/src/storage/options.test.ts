import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_DEBUG,
  DEFAULT_MODEL,
  __storageKeys,
  clearApiKey,
  hasApiKey,
  isAcceptableApiKey,
  readApiKey,
  readDebug,
  readModel,
  saveApiKey,
  saveDebug,
  saveModel,
} from "./options";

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

let storage: FakeStorage;

beforeEach(() => {
  storage = installChromeStorageMock();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("API key", () => {
  it("isAcceptableApiKey accepts sk-ant- prefixes", () => {
    expect(isAcceptableApiKey("sk-ant-abc123")).toBe(true);
    expect(isAcceptableApiKey("openai-abc")).toBe(false);
    expect(isAcceptableApiKey("")).toBe(false);
  });

  it("hasApiKey is false initially", async () => {
    expect(await hasApiKey()).toBe(false);
  });

  it("saveApiKey + readApiKey round-trip", async () => {
    await saveApiKey("sk-ant-abc123");
    expect(await hasApiKey()).toBe(true);
    expect(await readApiKey()).toBe("sk-ant-abc123");
    expect(storage.data[__storageKeys.apiKey]).toBe("sk-ant-abc123");
  });

  it("saveApiKey with empty string clears the key", async () => {
    await saveApiKey("sk-ant-abc123");
    await saveApiKey("");
    expect(await hasApiKey()).toBe(false);
  });

  it("clearApiKey removes the key", async () => {
    await saveApiKey("sk-ant-abc123");
    await clearApiKey();
    expect(await hasApiKey()).toBe(false);
  });
});

describe("model", () => {
  it("defaults to Haiku when no model is saved", async () => {
    expect(await readModel()).toBe(DEFAULT_MODEL);
  });

  it("round-trips a valid model", async () => {
    await saveModel("claude-sonnet-4-6");
    expect(await readModel()).toBe("claude-sonnet-4-6");
  });

  it("falls back to default when storage holds an unknown model", async () => {
    storage.data[__storageKeys.model] = "claude-bogus";
    expect(await readModel()).toBe(DEFAULT_MODEL);
  });
});

describe("debug toggles", () => {
  it("defaults to all-off", async () => {
    expect(await readDebug()).toEqual(DEFAULT_DEBUG);
  });

  it("round-trips toggles", async () => {
    await saveDebug({ verboseLogging: true, showCapturedContext: false });
    expect(await readDebug()).toEqual({
      verboseLogging: true,
      showCapturedContext: false,
    });
  });

  it("falls back to default when storage holds garbage", async () => {
    storage.data[__storageKeys.debug] = { not: "valid" };
    expect(await readDebug()).toEqual(DEFAULT_DEBUG);
  });
});
