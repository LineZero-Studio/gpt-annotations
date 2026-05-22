import { afterEach, describe, expect, it } from "vitest";
import {
  extractContextForClick,
  findAllAssistantMessageContainers,
  findAllMessageContainers,
  findEnclosingMessage,
  findMessageContainerByMessageId,
  findPrecedingUserMessageContainer,
  getConversationIdFromUrl,
  getMessageIdFromContainer,
  getMessagePlainText,
  getMessageRoleFromContainer,
  isInsideAssistantMessage,
  isOnChatGPT,
  resolveRangeFromAnchor,
  walkSubregionForHighlight,
} from "./adapter";
import { mountFixture } from "./test-utils";

afterEach(() => {
  document.body.replaceChildren();
});

describe("URL helpers", () => {
  it("getConversationIdFromUrl extracts hex/dash UUIDs", () => {
    expect(
      getConversationIdFromUrl(
        "https://chatgpt.com/c/6a01832a-a100-83ea-8370-7751b5c4b688",
      ),
    ).toBe("6a01832a-a100-83ea-8370-7751b5c4b688");
  });

  it("returns null for non-chatgpt hosts", () => {
    expect(
      getConversationIdFromUrl("https://example.com/c/abcdef-12345"),
    ).toBeNull();
  });

  it("isOnChatGPT only accepts chatgpt.com", () => {
    expect(isOnChatGPT("https://chatgpt.com")).toBe(true);
    expect(isOnChatGPT("https://openai.com")).toBe(false);
  });
});

describe("message lookups (short-convo fixture)", () => {
  it("finds all messages and identifies the assistant subset", () => {
    const { root, fixture } = mountFixture("short-convo");
    const all = findAllMessageContainers(root);
    expect(all.length).toBe(fixture.messageCount);
    const assistants = findAllAssistantMessageContainers(root);
    expect(assistants.length).toBeGreaterThan(0);
    for (const a of assistants) {
      expect(getMessageRoleFromContainer(a)).toBe("assistant");
      expect(getMessageIdFromContainer(a)).toMatch(/[0-9a-f-]{8,}/);
    }
  });

  it("findMessageContainerByMessageId round-trips with getMessageIdFromContainer", () => {
    const { root } = mountFixture("short-convo");
    const [first] = findAllAssistantMessageContainers(root);
    const id = getMessageIdFromContainer(first!)!;
    const recovered = findMessageContainerByMessageId(id, root);
    expect(recovered).toBe(first);
  });

  it("findPrecedingUserMessageContainer returns the prior user message", () => {
    const { root } = mountFixture("short-convo");
    const assistants = findAllAssistantMessageContainers(root);
    // Use an assistant after the first user message — the second/third
    // assistant in short-convo.
    const candidate = assistants.find((el) => {
      const preceding = findPrecedingUserMessageContainer(el, root);
      return preceding != null;
    });
    expect(candidate).toBeDefined();
  });
});

describe("subregion + click context", () => {
  it("walkSubregionForHighlight returns null for nodes outside assistant messages", () => {
    const { root } = mountFixture("short-convo");
    const outside = document.createElement("div");
    document.body.appendChild(outside);
    expect(walkSubregionForHighlight(outside)).toBeNull();
  });

  it("walkSubregionForHighlight finds the enclosing paragraph for a click in assistant text", () => {
    const { root } = mountFixture("short-convo");
    const assistantParagraph = root.querySelector('[data-message-author-role="assistant"] p');
    expect(assistantParagraph).not.toBeNull();
    const hit = walkSubregionForHighlight(assistantParagraph);
    expect(hit).not.toBeNull();
    expect(hit!.element.tagName.toLowerCase()).toBe("p");
    expect(hit!.text.length).toBeGreaterThan(0);
  });

  it("extractContextForClick returns null when click is outside an assistant message", () => {
    mountFixture("short-convo");
    const outside = document.createElement("p");
    document.body.appendChild(outside);
    const ev = new MouseEvent("click", { bubbles: true });
    Object.defineProperty(ev, "target", { value: outside });
    expect(extractContextForClick(ev)).toBeNull();
  });

  it("extractContextForClick captures a markdown anchor when data-start/data-end are present", () => {
    const { root } = mountFixture("short-convo");
    const target = root.querySelector('[data-message-author-role="assistant"] p[data-start]');
    expect(target).not.toBeNull();
    const ev = new MouseEvent("click", { bubbles: true });
    Object.defineProperty(ev, "target", { value: target });
    const ctx = extractContextForClick(ev);
    expect(ctx).not.toBeNull();
    expect(ctx!.anchor.span.source).toBe("markdown");
    expect(ctx!.anchor.span.offsetEnd).toBeGreaterThan(ctx!.anchor.span.offsetStart);
    expect(ctx!.anchor.messageId).toMatch(/[0-9a-f-]{8,}/);
    expect(ctx!.parentMessage.text.length).toBeGreaterThan(0);
  });

  it("isInsideAssistantMessage agrees with findEnclosingMessage role", () => {
    const { root } = mountFixture("short-convo");
    const assistantText = root.querySelector('[data-message-author-role="assistant"] p');
    expect(isInsideAssistantMessage(assistantText)).toBe(true);
    const userBlock = root.querySelector('[data-message-author-role="user"]');
    expect(findEnclosingMessage(userBlock)).toBe(userBlock);
    expect(isInsideAssistantMessage(userBlock)).toBe(false);
  });
});

describe("anchor round-trips", () => {
  it("markdown anchor round-trip locates the same element by data-start/data-end", () => {
    const { root } = mountFixture("short-convo");
    const target = root.querySelector<HTMLElement>(
      '[data-message-author-role="assistant"] p[data-start]',
    )!;
    const ev = new MouseEvent("click", { bubbles: true });
    Object.defineProperty(ev, "target", { value: target });
    const ctx = extractContextForClick(ev)!;
    const message = findMessageContainerByMessageId(ctx.anchor.messageId, root)!;
    const range = resolveRangeFromAnchor(message, ctx.anchor.span);
    expect(range).not.toBeNull();
    expect(range!.toString()).toBe(ctx.anchor.span.text);
  });

  it("text fallback recovers the range when markdown offsets shift", () => {
    const { root } = mountFixture("short-convo");
    const target = root.querySelector<HTMLElement>(
      '[data-message-author-role="assistant"] p[data-start]',
    )!;
    const ev = new MouseEvent("click", { bubbles: true });
    Object.defineProperty(ev, "target", { value: target });
    const ctx = extractContextForClick(ev)!;
    const message = findMessageContainerByMessageId(ctx.anchor.messageId, root)!;

    // Simulate ChatGPT shifting data-start by a few characters.
    const shifted = {
      ...ctx.anchor.span,
      offsetStart: ctx.anchor.span.offsetStart + 999,
      offsetEnd: ctx.anchor.span.offsetEnd + 999,
    };
    const range = resolveRangeFromAnchor(message, shifted);
    expect(range).not.toBeNull();
    expect(range!.toString()).toBe(ctx.anchor.span.text);
  });
});

describe("code-and-tables fixture", () => {
  // Note: the live captures used to seed these fixtures didn't actually
  // contain fenced code blocks, so we don't assert on <pre>. Both tables
  // and list items are well-represented and let us validate the
  // block-level granularity decision.

  it("treats a table as a single subregion (clicking a cell selects the table)", () => {
    const { root } = mountFixture("code-and-tables");
    const td = root.querySelector('[data-message-author-role="assistant"] td');
    expect(td).not.toBeNull();
    const hit = walkSubregionForHighlight(td);
    expect(hit?.element.tagName.toLowerCase()).toBe("table");
  });

  it("treats list items as per-item subregions", () => {
    const { root } = mountFixture("code-and-tables");
    const li = root.querySelector('[data-message-author-role="assistant"] li');
    expect(li).not.toBeNull();
    const hit = walkSubregionForHighlight(li);
    expect(hit?.element.tagName.toLowerCase()).toBe("li");
  });
});

describe("getMessagePlainText", () => {
  it("returns the message's text content with no markup", () => {
    const { root } = mountFixture("short-convo");
    const assistant = root.querySelector<HTMLElement>(
      '[data-message-author-role="assistant"]',
    )!;
    const text = getMessagePlainText(assistant);
    expect(text.length).toBeGreaterThan(0);
    expect(text).not.toContain("<");
  });
});
