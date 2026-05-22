import { uiDefaults } from "../../../../human/ui-defaults";
import type { CompressionContextPayload } from "../messaging/cs-sw";

/**
 * Render the per-call user content block sent to the LLM. Both providers
 * (Anthropic, Chrome built-in) use the same XML-ish framing so the same
 * system prompt works against either model without retuning.
 */
export function renderUserBlock(payload: CompressionContextPayload): string {
  const parts: string[] = [];
  if (payload.precedingUserMessage) {
    parts.push(
      `<user_prompt>\n${payload.precedingUserMessage.text}\n</user_prompt>`,
    );
  }
  parts.push(
    `<assistant_message>\n${payload.parentMessageText}\n</assistant_message>`,
  );
  parts.push(
    `<focused_region offset_start="${payload.clickedSpan.offsetStart}" offset_end="${payload.clickedSpan.offsetEnd}" source="${payload.clickedSpan.source}">\n${payload.clickedSpan.text}\n</focused_region>`,
  );
  return parts.join("\n\n");
}

export interface TrimmedPayload {
  payload: CompressionContextPayload;
  truncated: boolean;
}

/**
 * Bound the context payload before sending. The clicked span and the
 * preceding user message stay intact; the parent assistant message gets
 * symmetrically truncated around the clicked region to fit the budget.
 */
export function trimPayload(input: CompressionContextPayload): TrimmedPayload {
  const parentBudget = uiDefaults.context.parentMessageMaxChars;
  if (input.parentMessageText.length <= parentBudget) {
    return { payload: clampUserMessage(input), truncated: false };
  }

  const span = input.clickedSpan;
  const marker = uiDefaults.context.truncationMarker;
  const half = Math.floor(
    (parentBudget - span.text.length - marker.length * 2) / 2,
  );
  const center = Math.max(
    0,
    Math.min(span.offsetStart - half, input.parentMessageText.length - parentBudget),
  );
  const start = Math.max(0, center);
  const end = Math.min(input.parentMessageText.length, center + parentBudget);
  const truncatedText =
    (start > 0 ? marker : "") +
    input.parentMessageText.slice(start, end) +
    (end < input.parentMessageText.length ? marker : "");

  const clamped = clampUserMessage({
    ...input,
    parentMessageText: truncatedText,
  });
  return { payload: clamped, truncated: true };
}

function clampUserMessage(
  payload: CompressionContextPayload,
): CompressionContextPayload {
  if (!payload.precedingUserMessage) return payload;
  const budget = uiDefaults.context.precedingUserMessageMaxChars;
  if (payload.precedingUserMessage.text.length <= budget) return payload;
  return {
    ...payload,
    precedingUserMessage: {
      ...payload.precedingUserMessage,
      text:
        payload.precedingUserMessage.text.slice(0, budget) +
        uiDefaults.context.truncationMarker,
    },
  };
}
