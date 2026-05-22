import {
  findMessageContainerByMessageId,
  findScrollContainer,
} from "../lib/chatgpt-dom";

/**
 * Story 06-09: when a sidebar selection targets a message that ChatGPT
 * has virtualized off-screen, scroll the conversation container in
 * stages while watching for the message to mount.
 *
 * We don't know the off-screen message's exact position, so we scrub the
 * scroll position across a sequence of likely targets (top → middle →
 * bottom) and rely on the MutationObserver to fire when ChatGPT mounts
 * the target. If the message never mounts within the configured timeout,
 * we give up and surface a needs-attention signal (the latter is
 * deferred to a follow-up — for now we just return null).
 */

export interface ScrollToMountOptions {
  timeoutMs: number;
  // Optional: an explicit ordinal hint (lower = earlier in the conversation).
  // When omitted, we scrub through fractional offsets.
  hintFraction?: number;
}

export async function scrollToMountForMessage(
  messageId: string,
  options: ScrollToMountOptions,
): Promise<HTMLElement | null> {
  // Already mounted? No-op.
  const initial = findMessageContainerByMessageId(messageId);
  if (initial) return initial;

  const scrollContainer = findScrollContainer();
  if (!scrollContainer) return null;

  return new Promise<HTMLElement | null>((resolve) => {
    let settled = false;
    const observer = new MutationObserver(() => {
      if (settled) return;
      const found = findMessageContainerByMessageId(messageId);
      if (found) {
        settled = true;
        observer.disconnect();
        clearTimeout(timeoutHandle);
        // Center the found message in the viewport before resolving.
        found.scrollIntoView({ behavior: "smooth", block: "center" });
        resolve(found);
      }
    });
    observer.observe(scrollContainer, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-message-id"],
    });

    const timeoutHandle = setTimeout(() => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      resolve(null);
    }, options.timeoutMs);

    // Scrub through the conversation looking for the message. Tries
    // half-second intervals at fractional offsets so the MutationObserver
    // can fire as new messages mount.
    const fractions = options.hintFraction != null
      ? [options.hintFraction, 0, 0.25, 0.5, 0.75, 1]
      : [0, 0.25, 0.5, 0.75, 1];
    let i = 0;
    const stepHandle = setInterval(() => {
      if (settled) {
        clearInterval(stepHandle);
        return;
      }
      const fraction = fractions[i % fractions.length] ?? 0;
      i += 1;
      const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
      scrollContainer.scrollTop = Math.max(0, Math.floor(maxScroll * fraction));
      if (i >= fractions.length) clearInterval(stepHandle);
    }, 500);
  });
}
