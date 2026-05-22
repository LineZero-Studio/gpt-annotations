# Error Classification and Bubble Surfaces

## Sequence

- Epic: 05-llm-pipeline
- Order: 5
- Depends on: Service Worker Anthropic Client

## Goal

Classify Anthropic and network errors into actionable categories and render them in the bubble.

## Scope

- Classifier covering `missing-key`, `rate-limited`, `quota`, `network`, `other`.
- Bubble UI for each class:
  - `missing-key`: link to options page.
  - `rate-limited`: backoff countdown + manual retry.
  - `quota`: explanation + link to Anthropic billing docs.
  - `network`: retry.
  - `other`: retry + debug-info disclosure.
- All copy in `human/copy.ts`.

## Acceptance Criteria

- Mocked SDK errors trigger the correct classification.
- Each bubble state is visually distinct and renders the documented action.
- No partial output is saved as an annotation on any error path.
