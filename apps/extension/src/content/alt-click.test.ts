// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://chatgpt.com/" }

import { afterEach, describe, expect, it, vi } from "vitest";
import { startAltClickListener } from "./alt-click";
import { mountFixture } from "../lib/chatgpt-dom/test-utils";

afterEach(() => {
  document.body.replaceChildren();
});

describe("startAltClickListener", () => {
  it("ignores non-Alt clicks", () => {
    const send = vi.fn();
    const cleanup = startAltClickListener({ send });
    const target = document.createElement("p");
    document.body.appendChild(target);
    target.dispatchEvent(
      new MouseEvent("click", { bubbles: true, altKey: false }),
    );
    expect(send).not.toHaveBeenCalled();
    cleanup();
  });

  it("ignores Alt-clicks outside assistant messages", () => {
    const send = vi.fn();
    const cleanup = startAltClickListener({ send });
    const target = document.createElement("p");
    target.textContent = "outside";
    document.body.appendChild(target);
    target.dispatchEvent(
      new MouseEvent("click", { bubbles: true, altKey: true }),
    );
    expect(send).not.toHaveBeenCalled();
    cleanup();
  });

  it("dispatches start-compression for an Alt-click on an assistant paragraph", () => {
    const { root } = mountFixture("short-convo");
    // The short-convo fixture starts with a user turn; find the first
    // assistant paragraph instead.
    const assistantParagraph = root.querySelector<HTMLElement>(
      '[data-message-author-role="assistant"] p[data-start]',
    );
    expect(assistantParagraph).not.toBeNull();

    const send = vi.fn();
    const onCapture = vi.fn();
    const cleanup = startAltClickListener({
      send,
      onCapture,
      requestIdFactory: () => "req_fixed_1",
    });

    // The fixture's HTML doesn't include a real URL, so the conversation
    // ID lookup relies on window.location.href; this happy-dom test runs
    // under chatgpt.com (configured via the conversation-switch pragma is
    // local to its file — here we set it directly).
    window.history.replaceState(
      null,
      "",
      "https://chatgpt.com/c/" + (root.querySelector("[data-message-id]") as HTMLElement).getAttribute("data-message-id")!,
    );

    const ev = new MouseEvent("click", { bubbles: true, altKey: true });
    assistantParagraph!.dispatchEvent(ev);

    cleanup();

    expect(send).toHaveBeenCalledTimes(1);
    const message = send.mock.calls[0]![0];
    expect(message).toMatchObject({
      type: "start-compression",
      requestId: "req_fixed_1",
    });
    expect(message.payload.clickedSpan.source).toBe("markdown");
    expect(onCapture).toHaveBeenCalledOnce();
  });

  it("does NOT dispatch when the conversation ID is not in the URL", () => {
    const { root } = mountFixture("short-convo");
    const assistantParagraph = root.querySelector<HTMLElement>(
      '[data-message-author-role="assistant"] p[data-start]',
    );
    const send = vi.fn();
    const cleanup = startAltClickListener({
      send,
      requestIdFactory: () => "req",
    });
    window.history.replaceState(null, "", "https://chatgpt.com/");
    assistantParagraph!.dispatchEvent(
      new MouseEvent("click", { bubbles: true, altKey: true }),
    );
    cleanup();
    expect(send).not.toHaveBeenCalled();
  });
});
