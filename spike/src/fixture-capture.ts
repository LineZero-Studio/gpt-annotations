import {
  findAllMessageContainers,
  findScrollContainer,
  getConversationIdFromUrl,
} from "./extractor";
import type { CapturedFixture } from "./types";

/**
 * Capture a minimal HTML fixture of the current ChatGPT conversation for
 * archiving under spike/fixtures/. Includes only the messages container tree
 * so the fixture is small and self-contained.
 */
export function captureFixture(): CapturedFixture {
  const messages = findAllMessageContainers();
  const scrollContainer = findScrollContainer();

  const wrapper = document.createElement("div");
  wrapper.setAttribute("data-fixture-root", "true");
  for (const m of messages) {
    wrapper.appendChild(m.cloneNode(true));
  }

  return {
    capturedAt: new Date().toISOString(),
    url: window.location.href,
    conversationId: getConversationIdFromUrl(window.location.href),
    scrollContainerSelector: scrollContainer
      ? describePathFromMain(scrollContainer)
      : null,
    messageCount: messages.length,
    html: wrapper.outerHTML,
  };
}

/**
 * Copy a captured fixture to the clipboard as JSON, ready to paste into a file
 * under spike/fixtures/.
 *
 * Note: `navigator.clipboard.writeText` requires the document to be focused.
 * From the DevTools console, focus is on DevTools, so this often fails with
 * `NotAllowedError`. Prefer `downloadFixture` in that case.
 */
export async function copyFixtureToClipboard(name: string): Promise<void> {
  const fixture = captureFixture();
  const json = JSON.stringify({ name, ...fixture }, null, 2);
  await navigator.clipboard.writeText(json);
  // eslint-disable-next-line no-console
  console.info(
    `[compress-spike] copied fixture "${name}" with ${fixture.messageCount} messages to clipboard`,
  );
}

/**
 * Save a captured fixture as a JSON download. Works from the DevTools console
 * regardless of document focus. The file will land in your default Downloads
 * folder; move it into `spike/fixtures/` and commit.
 */
export function downloadFixture(name: string): void {
  const fixture = captureFixture();
  const json = JSON.stringify({ name, ...fixture }, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  // eslint-disable-next-line no-console
  console.info(
    `[compress-spike] downloaded ${name}.json (${fixture.messageCount} messages)`,
  );
}

function describePathFromMain(el: HTMLElement): string {
  // Best-effort short selector for documenting which scroll container matched.
  const main = document.querySelector("main");
  if (!main || !main.contains(el)) return el.tagName.toLowerCase();
  const path: string[] = [];
  let cur: HTMLElement | null = el;
  while (cur && cur !== main) {
    const id = cur.id ? `#${cur.id}` : "";
    const cls = cur.classList.length
      ? `.${Array.from(cur.classList).slice(0, 1).join(".")}`
      : "";
    path.unshift(`${cur.tagName.toLowerCase()}${id}${cls}`);
    cur = cur.parentElement;
  }
  return `main > ${path.join(" > ")}`;
}
