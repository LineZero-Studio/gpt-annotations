export type AnchorSource = "markdown" | "plain";

export interface AnchorSpan {
  offsetStart: number;
  offsetEnd: number;
  text: string;
  source: AnchorSource;
}

export interface Anchor {
  messageId: string;
  span: AnchorSpan;
}

export interface ClickContext {
  conversationId: string | null;
  anchor: Anchor;
  parentMessage: {
    id: string;
    text: string;
  };
  precedingUserMessage: {
    id: string;
    text: string;
  } | null;
}

export interface SubregionHit {
  element: HTMLElement;
  rect: DOMRect;
  range: Range;
  text: string;
}
