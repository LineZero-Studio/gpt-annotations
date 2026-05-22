import { describe, expect, it } from "vitest";
import {
  NoProviderError,
  selectProvider,
} from "./compression-provider";

describe("selectProvider", () => {
  it("auto: picks anthropic when a key is set", async () => {
    expect(
      await selectProvider({
        readPreference: async () => "auto",
        hasApiKey: async () => true,
        isBuiltinReady: async () => false,
      }),
    ).toBe("anthropic");
  });

  it("auto: falls back to builtin when no key but builtin is ready", async () => {
    expect(
      await selectProvider({
        readPreference: async () => "auto",
        hasApiKey: async () => false,
        isBuiltinReady: async () => true,
      }),
    ).toBe("builtin");
  });

  it("auto: throws NoProviderError when neither is available", async () => {
    await expect(
      selectProvider({
        readPreference: async () => "auto",
        hasApiKey: async () => false,
        isBuiltinReady: async () => false,
      }),
    ).rejects.toBeInstanceOf(NoProviderError);
  });

  it("anthropic mode: picks anthropic when key set", async () => {
    expect(
      await selectProvider({
        readPreference: async () => "anthropic",
        hasApiKey: async () => true,
        isBuiltinReady: async () => true,
      }),
    ).toBe("anthropic");
  });

  it("anthropic mode: throws when no key, even if builtin is available", async () => {
    const err = await selectProvider({
      readPreference: async () => "anthropic",
      hasApiKey: async () => false,
      isBuiltinReady: async () => true,
    }).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(NoProviderError);
    expect((err as NoProviderError).reason).toBe(
      "preference-anthropic-without-key",
    );
  });

  it("builtin mode: picks builtin when ready", async () => {
    expect(
      await selectProvider({
        readPreference: async () => "builtin",
        hasApiKey: async () => true,
        isBuiltinReady: async () => true,
      }),
    ).toBe("builtin");
  });

  it("builtin mode: throws when builtin not ready, even if key set", async () => {
    const err = await selectProvider({
      readPreference: async () => "builtin",
      hasApiKey: async () => true,
      isBuiltinReady: async () => false,
    }).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(NoProviderError);
    expect((err as NoProviderError).reason).toBe(
      "preference-builtin-unavailable",
    );
  });
});
