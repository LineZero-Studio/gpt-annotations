import type { MessageRole } from "./selectors";

export type AnchorSpan = {
  offsetStart: number;
  offsetEnd: number;
  text: string;
};

export type Anchor = {
  messageId: string;
  span: AnchorSpan;
};

export type ContextPayload = {
  conversationId: string | null;
  clickedSpan: AnchorSpan;
  parentMessage: { id: string; role: MessageRole; text: string };
  precedingUserMessage: { id: string; text: string } | null;
};

export type SubregionHit = {
  element: HTMLElement;
  rect: DOMRect;
  range: Range;
  text: string;
};

export type HealthCheckResult = {
  ok: boolean;
  details: Record<string, { ok: boolean; note?: string }>;
};

export type CapturedFixture = {
  capturedAt: string;
  url: string;
  conversationId: string | null;
  scrollContainerSelector: string | null;
  messageCount: number;
  html: string;
};
