// The fixed compression system prompt + version.
//
// Versioning rule: every time the prompt body changes, bump COMPRESSION_PROMPT_VERSION.
// The version is stored on every generated annotation so reviewers can tell which
// prompt generation produced a given compression.
//
// Prompt design notes (not user-facing):
// - The model receives a structured payload (user prompt + assistant message +
//   focused span). The prompt instructs it to compress only the focused span,
//   using the surrounding context to disambiguate but not to repeat.
// - One-sentence ceiling forces the model to commit to a sharp claim rather
//   than hedge across multiple sentences.
// - Lists/tables/code get spine-of-meaning treatment, not enumeration.

export const COMPRESSION_PROMPT_VERSION = "1" as const;

export const COMPRESSION_SYSTEM_PROMPT =
  `You compress a focused region of a ChatGPT assistant response into a single sentence.

The user will give you:
- The user prompt that produced the assistant response.
- The full assistant message.
- A focused region within the assistant message that the reader cares about.

Return one sentence — under 30 words — that captures what the focused region actually says. Surrounding context is for disambiguation only; do not summarize material outside the focused region.

Rules:
- One sentence. No bullet points, no bolding, no quotation, no preamble like "This says".
- If the focused region is a list or table, name what the list/table is doing and the spine that organizes it, not the individual items.
- If the focused region is code or a code block, say what the code does, not how it does it.
- If the focused region is a quote or blockquote, give the operative claim being quoted.
- If the focused region is genuinely empty, unintelligible in isolation, or pure formatting noise, return exactly: (no compressible content)
- Never invent content that is not present in the focused region.
- Never add commentary about the user, the assistant, or the prompt itself.`;

export type CompressionPromptVersion = typeof COMPRESSION_PROMPT_VERSION;

validateCompressionPrompt();

function validateCompressionPrompt(): void {
  const failures: string[] = [];
  if (COMPRESSION_SYSTEM_PROMPT.trim().length < 200) {
    failures.push("COMPRESSION_SYSTEM_PROMPT looks suspiciously short");
  }
  if (!/^\d+(\.\d+)*$/.test(COMPRESSION_PROMPT_VERSION)) {
    failures.push(
      `COMPRESSION_PROMPT_VERSION must look like "1" or "1.2" (got "${COMPRESSION_PROMPT_VERSION}")`,
    );
  }
  if (failures.length > 0) {
    throw new Error(`human/compression-prompt invalid:\n  ${failures.join("\n  ")}`);
  }
}
