// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://chatgpt.com/" }

import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { installConversationSwitchDetector } from "./conversation-switch";

beforeEach(() => {
  // Reset URL to a known starting point. happy-dom supports replaceState.
  window.history.replaceState(null, "", "https://chatgpt.com/");
});

afterEach(() => {
  window.history.replaceState(null, "", "https://chatgpt.com/");
});

describe("installConversationSwitchDetector", () => {
  it("reports the current conversation id from the URL", () => {
    window.history.replaceState(
      null,
      "",
      "https://chatgpt.com/c/6a01832a-a100-83ea-8370-7751b5c4b688",
    );
    const detector = installConversationSwitchDetector();
    expect(detector.current().conversationId).toBe(
      "6a01832a-a100-83ea-8370-7751b5c4b688",
    );
    detector.dispose();
  });

  it("fires onChange when history.pushState lands on a new conversation", async () => {
    const detector = installConversationSwitchDetector();
    const events: Array<string | null> = [];
    detector.onChange((e) => events.push(e.conversationId));

    window.history.pushState(
      null,
      "",
      "https://chatgpt.com/c/abcdef12-3456-7890-abcd-ef1234567890",
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(events).toEqual(["abcdef12-3456-7890-abcd-ef1234567890"]);
    detector.dispose();
  });

  it("fires onChange on popstate (back/forward)", async () => {
    window.history.replaceState(
      null,
      "",
      "https://chatgpt.com/c/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    );
    const detector = installConversationSwitchDetector();
    const events: Array<string | null> = [];
    detector.onChange((e) => events.push(e.conversationId));

    window.history.replaceState(
      null,
      "",
      "https://chatgpt.com/c/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
    );
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(events).toEqual(["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"]);
    detector.dispose();
  });

  it("reports null conversation id when navigating to the new-chat root", async () => {
    window.history.replaceState(
      null,
      "",
      "https://chatgpt.com/c/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    );
    const detector = installConversationSwitchDetector();
    const events: Array<{ id: string | null; prev: string | null }> = [];
    detector.onChange((e) =>
      events.push({ id: e.conversationId, prev: e.previousConversationId }),
    );
    window.history.pushState(null, "", "https://chatgpt.com/");
    await Promise.resolve();
    await Promise.resolve();
    expect(events).toEqual([
      {
        id: null,
        prev: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      },
    ]);
    detector.dispose();
  });

  it("ignores no-op pushState that keeps the same URL", async () => {
    window.history.replaceState(
      null,
      "",
      "https://chatgpt.com/c/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    );
    const detector = installConversationSwitchDetector();
    const events: Array<string | null> = [];
    detector.onChange((e) => events.push(e.conversationId));
    window.history.replaceState(
      null,
      "",
      "https://chatgpt.com/c/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(events).toEqual([]);
    detector.dispose();
  });
});
