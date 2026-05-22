// Shared validation limits for the REST API contract. The extension's UI
// constants in human/ui-defaults.ts mirror these; any drift between them is
// a bug.

export const limits = {
  // Public slug shape.
  publicSlugPrefix: "cmp_" as const,
  publicSlugMinTokenChars: 16,
  publicSlugMaxTokenChars: 64,

  // Annotation count + per-annotation text bounds. Match human/ui-defaults
  // values; the API rejects payloads exceeding these to bound abusive clients.
  maxAnnotationsPerSession: 200,
  compressionTextMaxChars: 1_000,
  parentMessageSnapshotMaxChars: 16_000,
  precedingUserMessageSnapshotMaxChars: 4_000,
  clickedSpanTextMaxChars: 16_000,
  pageTitleMaxChars: 512,
  chatgptConversationUrlMaxChars: 512,

  // Metadata bounds.
  extensionVersionMaxChars: 32,
  browserInfoMaxChars: 128,
  osInfoMaxChars: 128,

  // Identity bounds.
  messageIdMaxChars: 128,
  modelIdentifierMaxChars: 64,
  promptVersionMaxChars: 32,

  // Pin placement bounds.
  pinOffsetMaxAbs: 10_000,
} as const;

export type Limits = typeof limits;
