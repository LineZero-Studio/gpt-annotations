// Behavior and layout constants. These are tuned during development; runtime
// user configuration is out of scope for the MVP.

export const uiDefaults = {
  bubble: {
    minWidth: 240,
    maxWidth: 360,
    minHeight: 64,
    maxHeight: 280,
    viewportClampPadding: 12,
    openAnimationMs: 140,
    closeAnimationMs: 100,
  },

  pin: {
    size: 18,
    hitboxPadding: 8,
    edgeOffset: 6,
    numberFontSize: 11,
  },

  highlight: {
    mousemoveThrottleMs: 16,
  },

  drafts: {
    debounceMs: 250,
    maxStoredConversations: 50,
  },

  inflight: {
    perSessionCap: 1,
    queueMax: 4,
    streamHeartbeatMs: 20_000,
    resultRecordTtlMs: 5 * 60_000,
  },

  scrollToMount: {
    timeoutMs: 4_000,
    mutationDebounceMs: 80,
  },

  context: {
    parentMessageMaxChars: 16_000,
    precedingUserMessageMaxChars: 4_000,
    truncationMarker: "…",
  },

  annotations: {
    maxPerSession: 200,
    compressionMaxChars: 1_000,
    sameSpanOverlapThreshold: 0.5,
  },

  errorBackoff: {
    rateLimitedMinMs: 1_000,
    rateLimitedMaxMs: 30_000,
    networkRetries: 3,
  },
} as const;

export type UiDefaults = typeof uiDefaults;

validateUiDefaults();

function validateUiDefaults(): void {
  const failures: string[] = [];
  const checkPositive = (path: string, value: number): void => {
    if (!Number.isFinite(value) || value <= 0) {
      failures.push(`${path} must be a positive finite number (got ${value})`);
    }
  };
  const checkNonNegative = (path: string, value: number): void => {
    if (!Number.isFinite(value) || value < 0) {
      failures.push(`${path} must be a non-negative finite number (got ${value})`);
    }
  };

  const { bubble, pin, highlight, drafts, inflight, scrollToMount, context, annotations, errorBackoff } = uiDefaults;

  checkPositive("bubble.minWidth", bubble.minWidth);
  checkPositive("bubble.maxWidth", bubble.maxWidth);
  if (bubble.maxWidth < bubble.minWidth) failures.push("bubble.maxWidth < bubble.minWidth");
  checkPositive("bubble.minHeight", bubble.minHeight);
  checkPositive("bubble.maxHeight", bubble.maxHeight);
  if (bubble.maxHeight < bubble.minHeight) failures.push("bubble.maxHeight < bubble.minHeight");
  checkNonNegative("bubble.viewportClampPadding", bubble.viewportClampPadding);
  checkPositive("bubble.openAnimationMs", bubble.openAnimationMs);
  checkPositive("bubble.closeAnimationMs", bubble.closeAnimationMs);

  checkPositive("pin.size", pin.size);
  checkNonNegative("pin.hitboxPadding", pin.hitboxPadding);
  checkNonNegative("pin.edgeOffset", pin.edgeOffset);
  checkPositive("pin.numberFontSize", pin.numberFontSize);

  checkPositive("highlight.mousemoveThrottleMs", highlight.mousemoveThrottleMs);

  checkPositive("drafts.debounceMs", drafts.debounceMs);
  checkPositive("drafts.maxStoredConversations", drafts.maxStoredConversations);

  checkPositive("inflight.perSessionCap", inflight.perSessionCap);
  checkPositive("inflight.queueMax", inflight.queueMax);
  checkPositive("inflight.streamHeartbeatMs", inflight.streamHeartbeatMs);
  checkPositive("inflight.resultRecordTtlMs", inflight.resultRecordTtlMs);

  checkPositive("scrollToMount.timeoutMs", scrollToMount.timeoutMs);
  checkPositive("scrollToMount.mutationDebounceMs", scrollToMount.mutationDebounceMs);

  checkPositive("context.parentMessageMaxChars", context.parentMessageMaxChars);
  checkPositive("context.precedingUserMessageMaxChars", context.precedingUserMessageMaxChars);
  if (context.truncationMarker.length === 0) failures.push("context.truncationMarker is empty");

  checkPositive("annotations.maxPerSession", annotations.maxPerSession);
  checkPositive("annotations.compressionMaxChars", annotations.compressionMaxChars);
  if (annotations.sameSpanOverlapThreshold <= 0 || annotations.sameSpanOverlapThreshold > 1) {
    failures.push("annotations.sameSpanOverlapThreshold must be in (0, 1]");
  }

  checkPositive("errorBackoff.rateLimitedMinMs", errorBackoff.rateLimitedMinMs);
  checkPositive("errorBackoff.rateLimitedMaxMs", errorBackoff.rateLimitedMaxMs);
  if (errorBackoff.rateLimitedMaxMs < errorBackoff.rateLimitedMinMs) {
    failures.push("errorBackoff.rateLimitedMaxMs < rateLimitedMinMs");
  }
  if (!Number.isInteger(errorBackoff.networkRetries) || errorBackoff.networkRetries < 0) {
    failures.push("errorBackoff.networkRetries must be a non-negative integer");
  }

  if (failures.length > 0) {
    throw new Error(`human/ui-defaults invalid:\n  ${failures.join("\n  ")}`);
  }
}
