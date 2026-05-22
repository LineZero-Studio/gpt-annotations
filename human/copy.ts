// User-facing strings. Edit freely; the validator below enforces non-empty
// required entries and consistent placeholders.

export const copy = {
  sidePanel: {
    emptyOnNonChatgpt:
      "Open this side panel on chatgpt.com to use ChatGPT Compress.",
    emptyOnNewChat:
      "Open a conversation in ChatGPT to start a session.",
    sessionEmptyHint:
      "Hold Alt and click any part of an assistant message to compress it.",
    inflightIndicator: "Compressing…",
    versionedSessionBanner:
      "A newer version of this shared session is available.",
    loadLatestVersion: "Load latest version",
    healthCheckFailed:
      "Couldn't read this ChatGPT layout — the extension may need an update.",
  },

  bubble: {
    streamingPlaceholder: "Compressing…",
    actionRegenerate: "Regenerate",
    actionDelete: "Delete",
    actionRetry: "Retry",
    confirmDelete: "Delete this compression?",
  },

  errors: {
    missingApiKey: {
      title: "Add your Anthropic API key",
      body: "Open extension options to paste a key. ChatGPT Compress uses your own Anthropic key for every request.",
      action: "Open options",
    },
    rateLimited: {
      title: "Rate limited",
      body: "Anthropic is throttling requests. Retrying with backoff.",
      action: "Retry now",
    },
    quotaExceeded: {
      title: "Anthropic quota exceeded",
      body: "Your Anthropic account is out of credit or has hit a billing limit.",
      action: "Open Anthropic billing",
    },
    network: {
      title: "Network error",
      body: "Couldn't reach Anthropic. Check your connection and retry.",
      action: "Retry",
    },
    other: {
      title: "Compression failed",
      body: "An unexpected error occurred. See debug info for details.",
      action: "Retry",
    },
    extractionFailed:
      "Couldn't read this ChatGPT message — the extension may need an update.",
    emptyCompression: "(no compressible content)",
  },

  options: {
    apiKeyLabel: "Anthropic API key",
    apiKeyPlaceholder: "sk-ant-…",
    apiKeySetIndicator: "Key set",
    apiKeyUnsetIndicator: "No key",
    apiKeyShapeWarning:
      "That key doesn't look like an Anthropic key (expected to start with sk-ant-).",
    modelLabel: "Model",
    modelHaiku: "Claude Haiku 4.5 (fast, low cost)",
    modelSonnet: "Claude Sonnet 4.6 (balanced)",
    debugVerboseLogging: "Verbose logging",
    debugShowCapturedContext: "Show captured context in bubble",
    providerLabel: "Compression provider",
    providerAuto: "Auto — Anthropic when a key is set, otherwise built-in",
    providerAnthropic: "Anthropic only (uses your API key)",
    providerBuiltin: "Built-in only (Chrome's on-device model, no key needed)",
    providerBuiltinNotAvailable:
      "Chrome's on-device model isn't available in this browser. Try Chrome 138+ with the on-device model component downloaded (chrome://components → \"Optimization Guide On Device Model\").",
    providerBuiltinDownloadable:
      "Chrome's on-device model is supported but hasn't been downloaded yet. Visit chrome://components and update \"Optimization Guide On Device Model\" to enable it.",
    providerBuiltinAvailable:
      "Chrome's on-device model is ready. Compressions will run locally with no API key — quality is lower than Claude but the data never leaves your browser.",
  },

  share: {
    previewTitle: "Review what will be shared",
    previewIntro:
      "Sharing publishes the conversation text below to ChatGPT Compress's backend. Anyone with the share link will be able to read it.",
    previewConfirm: "Publish snapshot",
    previewCancel: "Cancel",
    publishSuccessTitle: "Share link ready",
    fallbackSessionIdLabel: "Session ID",
    fallbackConversationUrlLabel: "ChatGPT conversation URL",
  },

  fork: {
    confirmTitle: "Create a new version?",
    confirmBody:
      "This shared session is read-only. Saving this change will create a new version under the same conversation.",
    confirmAction: "Create new version",
    cancelAction: "Cancel",
  },
} as const;

export type Copy = typeof copy;

validateCopy();

function validateCopy(): void {
  const required: string[] = [];
  const walk = (node: unknown, path: string): void => {
    if (typeof node === "string") {
      if (node.length === 0) required.push(path);
      return;
    }
    if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`);
    }
  };
  walk(copy, "copy");
  if (required.length > 0) {
    throw new Error(
      `human/copy: empty required strings at:\n  ${required.join("\n  ")}`,
    );
  }
}
