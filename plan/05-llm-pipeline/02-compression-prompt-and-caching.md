# Compression Prompt and Prompt Caching

## Sequence

- Epic: 05-llm-pipeline
- Order: 2
- Depends on: Human-editable DX Defaults, Service Worker Anthropic Client

## Goal

Wire the constant compression system prompt from `human/compression-prompt.ts` into Anthropic requests with prompt caching enabled on the static blocks.

## Scope

- System prompt + extraction format header marked with the Anthropic prompt-cache hint.
- Variable per-call user content block contains the structured `contextPayload`.
- Prompt version from `human/compression-prompt.ts` stored on the resulting annotation.
- Token-budget guard: if `contextPayload` exceeds budget, truncate parent assistant message symmetrically around the clicked span and flag truncation in metadata.

## Acceptance Criteria

- Two consecutive requests in the same session show cache-hit usage in the response (verified against the Anthropic response metadata).
- Bumping the prompt version is reflected on newly generated annotations and not retroactively.
- A test feeds an oversized context and verifies symmetric truncation around the clicked span.
